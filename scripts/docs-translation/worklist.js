#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { parseDocsMdxUnits } = require('./mdx-units');
const { decodeDocsUnitSource, unitKey, recoverTranslations } = require('./recover');
const { parseJsonUnits } = require('./json-units');
const { boldLabels, translatedPageLabels } = require('./page-labels');
const { quotedMessages, readMessages, messagesForLocale, describesCurrentApp } = require('./app-messages');
const { readState, unitHash, attemptKeys } = require('./state');
const { findRenderIssues } = require('./render-check');
const {
  LOCALES, AUDIT_EXCLUDE_DEFAULT, isSignificantProse, lineToProse,
  UNTRANSLATED_PROP_ALLOWLIST, sourceToTranslatedPath, jsonSourceToTranslatedPath,
} = require('../check-translation-completeness');

const PACKET_MAX_CHARS = 30000;
// gpt-6-luna stopped on 7 of 11 packets of 76-109 files in the 2026-10-06 run; keep packets small.
const PACKET_MAX_FILES = 20;
// Stop spending model budget on units that fail three runs for the same English hash.
const QUARANTINE_AFTER = 3;
const LOCALE_NAMES = {
  es: 'Spanish', fr: 'French', de: 'German', nl: 'Dutch', ja: 'Japanese',
  'pt-BR': 'Portuguese (Brazil)', ko: 'Korean', it: 'Italian', ar: 'Arabic',
  'hi-IN': 'Hindi (India)', 'zh-CN': 'Chinese (Simplified)',
};

function buildWorklist({ rootDir, locales = LOCALES, maxUnits = Infinity, packetMaxChars = PACKET_MAX_CHARS, packetMaxFiles = PACKET_MAX_FILES, first = [], retryQuarantined = false, holdRounds }) {
  // --first: an exact English source path, or a directory prefix.
  const firstRank = source => {
    const index = first.findIndex(p => source === p || source.startsWith(p.endsWith('/') ? p : `${p}/`));
    return index === -1 ? first.length : index;
  };
  const isFirst = source => firstRank(source) < first.length;
  const state = readState(rootDir);
  const gitCache = new Map();
  function git(args, allowFailure = false) {
    const key = JSON.stringify(args);
    if (!gitCache.has(key)) {
      try {
        gitCache.set(key, execFileSync('git', ['-C', rootDir, ...args], {
          encoding: 'utf8', stdio: ['ignore', 'pipe', allowFailure ? 'ignore' : 'pipe'],
        }));
      } catch (error) {
        if (!allowFailure) throw error;
        gitCache.set(key, null);
      }
    }
    return gitCache.get(key);
  }
  function walkJson(directory) {
    if (!fs.existsSync(path.join(rootDir, directory))) return [];
    return fs.readdirSync(path.join(rootDir, directory), { withFileTypes: true }).flatMap(entry => {
      const file = `${directory}/${entry.name}`;
      return entry.isDirectory() ? walkJson(file) : entry.isFile() && file.endsWith('.json') ? [file] : [];
    });
  }
  function baseline(source, target, entry) {
    if (entry.source && git(['cat-file', '-e', entry.source], true) !== null) {
      return { blob: entry.source, text: git(['cat-file', '-p', entry.source]) };
    }
    const commit = git(['log', '-1', '--format=%H', '--', target]).trim();
    const text = commit ? git(['show', `${commit}:${source}`], true) : null;
    return text === null ? { blob: null, text: null }
      : { blob: git(['rev-parse', `${commit}:${source}`]).trim(), text };
  }

  const exclude = new RegExp(process.env.AUDIT_EXCLUDE ?? AUDIT_EXCLUDE_DEFAULT);
  const sources = [
    ...git(['ls-files', '-z', 'versioned_docs']).split('\0').filter(file => /\.mdx?$/.test(file)),
    ...walkJson('i18n/en'),
  ].filter(file => !exclude.test(file)).sort();
  const selectedLocales = LOCALES.filter(locale => locales.includes(locale));
  const glossary = JSON.parse(fs.readFileSync(path.join(rootDir, 'scripts/docs-translation/glossary.json'), 'utf8'));
  const messages = readMessages(rootDir);
  const localeMessages = Object.fromEntries(selectedLocales.map(locale => [locale, messagesForLocale(messages, locale, glossary)]));
  const groups = [];
  const plan = { targets: [], quarantined: [], held_unaligned: [] };
  const summary = {
    total: 0, packets: 0,
    targets: { translate: 0, refresh: 0, record: 0, unchanged: 0, deferred: 0 },
    deferred_units: 0, locales: {}, quarantined: 0, held_unaligned: 0,
  };
  // An open i18n-round branch owns the pages it translates until it merges, so other runs skip them.
  // GitHub deletes a round branch on merge and the caller fetches with --prune, so the hold lifts by itself.
  const held = new Set();
  if (holdRounds !== undefined) {
    const changed = new Set();
    const refs = git(['for-each-ref', '--format=%(refname)', 'refs/remotes/origin/i18n-round/']).split('\n').filter(Boolean);
    for (const ref of refs) {
      const mb = git(['merge-base', `origin/${holdRounds}`, ref], true);
      if (mb === null) continue;
      for (const file of git(['diff', '--name-only', mb.trim(), ref, '--', 'i18n']).split('\n')) changed.add(file);
    }
    for (const source of sources) {
      if (LOCALES.some(locale => changed.has((source.endsWith('.json') ? jsonSourceToTranslatedPath : sourceToTranslatedPath)(source, locale)))) held.add(source);
    }
    summary.held = [...held].sort();
    if (held.size) process.stderr.write(`holding ${held.size} page(s) for open i18n-round branches\n`);
  }

  for (const source of sources.filter(file => !held.has(file))) {
    const sourceText = fs.readFileSync(path.join(rootDir, source), 'utf8');
    const currentBlob = git(['hash-object', source]).trim();
    const kind = source.endsWith('.json') ? 'json' : 'mdx';
    const parsed = kind === 'mdx' ? parseDocsMdxUnits(source, sourceText) : null;
    const units = kind === 'json' ? parseJsonUnits(sourceText).map(unit => ({ ...unit, type: 'json' }))
      : parsed.units.map((unit, index) => ({ ...unit, index, source: decodeDocsUnitSource(parsed, unit) }));
    const keys = units.map(unit => (kind === 'json' ? ['json', unit.key, '', unit.source].join('\u0000') : unitKey(unit, unit.source)));
    const attemptKeyList = attemptKeys(keys.map(unitHash));
    const group = { source, priority: Infinity, targets: [], count: 0 };
    for (const locale of selectedLocales) {
      const target = (kind === 'json' ? jsonSourceToTranslatedPath : sourceToTranslatedPath)(source, locale);
      const exists = fs.existsSync(path.join(rootDir, target));
      const saved = state[target] ?? {};
      const old = exists ? baseline(source, target, saved) : { blob: null, text: null };
      const targetText = exists ? fs.readFileSync(path.join(rootDir, target), 'utf8') : null;
      let targetJson;
      if (kind === 'json' && exists) {
        try { targetJson = JSON.parse(targetText); } catch { targetJson = undefined; }
      }
      const oldJson = kind === 'json' && old.text !== null ? JSON.parse(old.text) : null;
      const pageMessages = describesCurrentApp(source) ? localeMessages[locale] : {};
      const { translations: recovered = new Map(), unpairedTarget = 0, oldKeys = new Set(), rejectedKeys = new Set() } = kind === 'mdx' && old.text !== null ? recoverTranslations({
        file: target, locale, oldEnglishPath: source, oldEnglish: old.text, target: targetText, messages: pageMessages,
      }) : {};
      const pending = [];
      const reused = {};
      const reasons = { missing: 0, changed: 0, unaligned: 0, english: 0, unpaired: 0, render: 0 };
      let quarantined = 0;
      for (const [position, unit] of units.entries()) {
        const key = keys[position];
        const hash = unitHash(key);
        const attempts = saved.attempts?.[attemptKeyList[position]] ?? 0;
        if (attempts >= QUARANTINE_AFTER && !retryQuarantined) {
          const quoted = quotedMessages(unit.source, pageMessages);
          plan.quarantined.push({ target, unit: `u${unit.index}`, source: unit.source, attempts,
            ...(quoted.length ? { app_messages: quoted } : {}) });
          quarantined += 1;
          summary.quarantined += 1;
          continue;
        }
        let translation;
        let reason;
        if (!exists || (kind === 'json' && targetJson === undefined)) {
          translation = saved.partial?.[hash];
          if (translation === undefined || translation === null) reason = 'missing';
        } else {
          if (kind === 'mdx') translation = recovered.get(key) ?? saved.partial?.[hash];
          else {
            const value = targetJson?.[unit.key];
            const message = typeof value === 'string' ? value : value?.message;
            const oldValue = oldJson?.[unit.key];
            const oldMessage = typeof oldValue === 'string' ? oldValue : oldValue?.message;
            translation = typeof message === 'string' && message.length > 0
              && (old.text === null || oldMessage === unit.source) ? message : saved.partial?.[hash];
          }
          const significant = kind === 'json' ? /\p{L}/u.test(unit.source)
            : isSignificantProse(lineToProse(unit.source)) && !UNTRANSLATED_PROP_ALLOWLIST.has(unit.source.trim());
          // A key the old English already had did not change; its translation just did not align.
          // A rejected pair aligned but its translation is broken, so it is re-translated as changed.
          if (translation === undefined || translation === null) reason = oldKeys.has(key) && !rejectedKeys.has(key) ? 'unaligned' : 'changed';
          else if (translation === unit.source && significant && !saved.same?.includes(hash)) reason = 'english';
        }
        // Resend reused units whose bold or italics render wrong (the regex skips the parser for most,
        // snake_case included).
        if (!reason && kind === 'mdx' && /\*|(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/.test(translation)
          && findRenderIssues(unit.source, translation).length > 0) reason = 'render';
        if (reason) {
          pending.push(unit.index);
          reasons[reason] += 1;
        } else reused[unit.index] = translation;
      }
      let status = pending.length ? 'translate' : quarantined ? 'unchanged' : old.blob !== currentBlob || !exists ? 'refresh'
        : saved.source !== currentBlob ? 'record' : 'unchanged';
      if (status === 'refresh' && unpairedTarget > 0) {
        status = 'translate';
        pending.push(...units.map(unit => unit.index));
        for (const index of Object.keys(reused)) delete reused[index];
        reasons.unpaired = pending.length;
      }
      // English unchanged since the target was built: re-translating would only replace a good
      // translation the aligner failed to pair, so hold the target and report it instead.
      if (exists && old.blob === currentBlob && reasons.unaligned > 0) {
        plan.held_unaligned.push({ target, source, locale, unaligned: reasons.unaligned, pending_other: pending.length - reasons.unaligned });
        summary.held_unaligned += 1;
        process.stderr.write(`holding ${target}: ${reasons.unaligned} units unaligned, English unchanged\n`);
        continue;
      }
      const entry = { target, source, locale, kind, status, source_blob: currentBlob, pending };
      if (status !== 'record') entry.reused = reused;
      const quoted = pending.flatMap(index => quotedMessages(units[index].source, pageMessages));
      if (quoted.length) entry.app_messages = Object.fromEntries(quoted.map(message => [message, pageMessages[message]]));
      entry.reasons = reasons;
      if (status === 'translate') {
        const priority = kind === 'json' ? 0 : reasons.unpaired ? 4 : reasons.changed || reasons.unaligned ? 1 : reasons.missing ? 3 : 2;
        group.priority = Math.min(group.priority, priority);
        group.count += pending.length;
        const labels = kind === 'mdx' ? translatedPageLabels(Object.entries(reused)
          .map(([index, text]) => [units[index].source, text])) : null;
        group.targets.push({ entry, units: units.filter(unit => pending.includes(unit.index)), exists, labels });
      } else {
        summary.targets[status] += 1;
        if (status !== 'unchanged') plan.targets.push(entry);
      }
    }
    if (group.targets.length) groups.push(group);
  }

  for (const group of groups) {
    const time = git(['log', '-1', '--format=%ct', '--', group.source], true)?.trim();
    const age = Number(time);
    group.age = time && Number.isFinite(age) ? age : Infinity;
  }
  // Oldest English change first, so a group deferred by the cap (even one larger than the cap, which then runs alone) goes first on the next run.
  groups.sort((a, b) => firstRank(a.source) - firstRank(b.source)
    || a.age - b.age || a.priority - b.priority || (a.source < b.source ? -1 : a.source > b.source ? 1 : 0));
  const taken = [];
  let deferred = false;
  for (const [index, group] of groups.entries()) {
    const over = index > 0 && summary.total + group.count > maxUnits;
    // A --first group that does not fit waits for a later run; it does not stop the run.
    if (over && !isFirst(group.source)) deferred = true;
    if (deferred || over) {
      summary.targets.deferred += group.targets.length;
      summary.deferred_units += group.count;
    } else {
      summary.total += group.count;
      summary.targets.translate += group.targets.length;
      taken.push(...group.targets);
      plan.targets.push(...group.targets.map(item => item.entry));
    }
  }

  const packets = [];
  for (const locale of selectedLocales) {
    let packet;
    for (const { entry, units, exists, labels } of taken.filter(item => item.entry.locale === locale)) {
      const chars = units.reduce((sum, unit) => sum + unit.source.length, 0);
      if (!packet || packet.counts.chars + chars > packetMaxChars || packet.counts.files >= packetMaxFiles) {
        const notes = `scripts/docs-translation/locale-context/${locale}.md`;
        packet = {
          locale, locale_name: LOCALE_NAMES[locale],
          locale_notes: fs.existsSync(path.join(rootDir, notes)) ? notes : null,
          glossary: glossary[locale] ?? {}, counts: { units: 0, files: 0, chars: 0 }, files: {},
        };
        packets.push(packet);
      }
      const packetUnits = {};
      const pageLabels = new Map();
      for (const unit of units) {
        if (labels?.size) {
          for (const label of boldLabels(unit.source)) {
            if (labels.has(label)) pageLabels.set(label, labels.get(label));
          }
        }
        const value = { type: unit.type, source: unit.source };
        for (const field of ['key', 'attr', 'description']) {
          if (unit[field] !== undefined) value[field] = unit[field];
        }
        packetUnits[`u${unit.index}`] = value;
      }
      packet.files[entry.target] = {
        source_path: entry.source, existing_translation: exists ? entry.target : null,
        kind: entry.kind,
        ...(pageLabels.size ? { page_labels: Object.fromEntries(pageLabels) } : {}),
        ...(entry.app_messages ? { app_messages: entry.app_messages } : {}),
        units: packetUnits,
      };
      packet.counts.units += units.length;
      packet.counts.files += 1;
      packet.counts.chars += chars;
      const counts = summary.locales[locale] ??= { units: 0, files: 0 };
      counts.units += units.length;
      counts.files += 1;
    }
  }
  summary.packets = packets.length;
  plan.targets.sort((a, b) => a.target < b.target ? -1 : a.target > b.target ? 1 : 0);
  return { packets, plan, summary };
}

function runCli(argv) {
  const args = { rootDir: path.resolve(__dirname, '../..') };
  let outDir;
  let planFile;
  for (let i = 0; i < argv.length; i += 1) {
    const option = argv[i];
    if (option === '--retry-quarantined') {
      args.retryQuarantined = true;
      continue;
    }
    if (!['--out', '--plan', '--locale', '--first', '--max-units', '--root', '--hold-rounds'].includes(option)) {
      throw new Error(`Unknown argument: ${option}`);
    }
    const value = argv[++i];
    if (!value || value.startsWith('-')) throw new Error(`Missing value for ${option}`);
    if (option === '--out') outDir = path.resolve(value);
    if (option === '--plan') planFile = path.resolve(value);
    if (option === '--root') args.rootDir = path.resolve(value);
    if (option === '--first') (args.first ??= []).push(value);
    if (option === '--hold-rounds') args.holdRounds = value;
    if (option === '--locale') {
      if (!LOCALES.includes(value)) throw new Error(`Unknown locale: ${value}`);
      (args.locales ??= []).push(value);
    }
    if (option === '--max-units') {
      if (!/^[0-9]+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) <= 0) {
        throw new Error('--max-units must be a positive integer');
      }
      args.maxUnits = Number(value);
    }
  }
  if (!outDir) throw new Error('--out is required');
  if (!planFile) throw new Error('--plan is required');
  const { packets, plan, summary } = buildWorklist(args);
  fs.mkdirSync(outDir, { recursive: true });
  for (const file of fs.readdirSync(outDir)) {
    if (file.endsWith('.json')) fs.unlinkSync(path.join(outDir, file));
  }
  const chunks = {};
  for (const packet of packets) {
    chunks[packet.locale] = (chunks[packet.locale] ?? 0) + 1;
    const name = `${packet.locale}-${String(chunks[packet.locale]).padStart(2, '0')}`;
    fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(packet, null, 2) + '\n');
  }
  fs.mkdirSync(path.dirname(planFile), { recursive: true });
  fs.writeFileSync(planFile, JSON.stringify(plan, null, 2) + '\n');
  process.stdout.write(JSON.stringify(summary) + '\n');
}

if (require.main === module) {
  try {
    runCli(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

module.exports = { buildWorklist, runCli, PACKET_MAX_CHARS, PACKET_MAX_FILES, QUARANTINE_AFTER };
