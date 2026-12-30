#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { parseDocsMdxUnits, applyDocsMdxTranslations } = require('./mdx-units');
const { parseJsonUnits, applyJsonTranslations } = require('./json-units');
const { boldLabels, translatedPageLabels } = require('./page-labels');
const { quotedMessages, sameMessage } = require('./app-messages');
const { QUARANTINE_AFTER } = require('./worklist');
const {
  decodeDocsUnitSource, unitKey, STRUCTURAL_ISSUE_CODES, tableCellCount, sourceNumbersKept, unitIssues,
} = require('./recover');
const { readState, serializeState, writeState, unitHash, attemptKeys } = require('./state');
const {
  applyStableHeadingAnchorsFromSource, missingPreservedHeadingAnchors,
  restoreNonBreadcrumbInlineCodeSpans,
} = require('./heading-anchors');
const {
  normalizeAdminBreadcrumbInlineCode, validateDocsMdxStructure,
} = require('./docs-qa');
const {
  LOCALES, sourceToTranslatedPath,
  findUntranslatedProps, findLeftoverProse, isStub, findMissingSections,
} = require('../check-translation-completeness');
const { canonicalizeDescriptionQuoting, findTrailingBackslashValues, validateFrontmatter } = require('../validate-frontmatter');
const { findRenderIssues, repairLiteralEmphasis } = require('./render-check');

// A unit split around inline code can open a paren that an English letterless fragment
// closes (or close one it opened), so the translation must use the same ASCII paren.
function asciiUnpairedParens(source, text) {
  const unpaired = (chars, open, close) => {
    const opens = [];
    const closes = [];
    chars.forEach((char, index) => {
      if (open.includes(char)) opens.push(index);
      else if (close.includes(char)) { if (opens.length) opens.pop(); else closes.push(index); }
    });
    return { opens, closes };
  };
  const english = unpaired([...source], '(', ')');
  if (!english.opens.length && !english.closes.length) return text;
  const chars = [...text];
  const found = unpaired(chars, '(（', ')）');
  const swap = (indices, wide, ascii, count) => {
    let need = count - indices.filter(index => chars[index] === ascii).length;
    for (const index of indices) if (need > 0 && chars[index] === wide) [chars[index], need] = [ascii, need - 1];
  };
  swap([...found.opens].reverse(), '（', '(', english.opens.length);
  swap(found.closes, '）', ')', english.closes.length);
  return chars.join('');
}

function applyResults({ rootDir, plan, results }) {
  const state = readState(rootDir);
  const previousTargets = new Set(Object.keys(state));
  const report = { applied: 0, rejected: 0, warnings: 0, missing: 0,
    files_written: [], files_incomplete: [], sources_held_back: [], rejected_details: [], warning_details: [], app_messages_parked: [] };
  // A parked unit leaves its page stale, so each one that quotes an app message is named.
  const parked = new Map((plan.quarantined ?? []).filter(item => item.app_messages)
    .map(({ target, unit, app_messages }) => [`${target} ${unit}`, { target, unit, messages: app_messages }]));
  const candidates = [];
  for (const entry of plan.targets) {
    const { target, source, locale, kind, status, source_blob, pending, reused } = entry;
    const saved = state[target] ??= {};
    if (status === 'record') {
      saved.source = source_blob;
      continue;
    }
    const english = fs.readFileSync(path.join(rootDir, source), 'utf8');
    const targetPath = path.join(rootDir, target);
    const existing = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf8') : undefined;
    const parsed = kind === 'mdx' ? parseDocsMdxUnits(source, english) : null;
    const units = kind === 'mdx' ? parsed.units : parseJsonUnits(english);
    const translations = new Map(Object.entries(reused ?? {}).map(([index, text]) => [Number(index), text]));
    const pageTranslatedLabels = kind === 'mdx' ? translatedPageLabels([...translations]
      .filter(([index]) => units[index])
      .map(([index, text]) => [decodeDocsUnitSource(parsed, units[index]), text])) : null;
    const accepted = {};
    const quoting = [];
    const hashes = units.map(unit => unitHash(kind === 'mdx' ? unitKey(unit, decodeDocsUnitSource(parsed, unit)) : ['json', unit.key, '', unit.source].join('\u0000')));
    const keys = attemptKeys(hashes);
    for (const index of pending) {
      const id = `u${index}`;
      const unit = units[index];
      const decoded = kind === 'mdx' ? decodeDocsUnitSource(parsed, unit) : unit.source;
      const hash = hashes[index];
      // Count pending attempts now; clear translated ones after whole-file checks.
      (saved.attempts ??= {})[keys[index]] = (saved.attempts[keys[index]] ?? 0) + 1;
      const appMessages = kind === 'mdx' ? quotedMessages(decoded, entry.app_messages ?? {}) : [];
      if (appMessages.length) quoting.push({ key: keys[index], unit: id, messages: appMessages });
      let text = results.filter(result => result?.locale === locale)
        .map(result => result.files?.[target]?.[id]).find(value => value !== undefined);
      if (typeof text !== 'string') {
        report.missing += 1;
        continue;
      }
      let issues = [];
      let repaired = false;
      const reasons = [];
      if (kind === 'mdx') {
        text = text.replace(/（(`[^`\n]+`)）/g, '($1)');
        text = asciiUnpairedParens(decoded, text);
        text = restoreNonBreadcrumbInlineCodeSpans(decoded, normalizeAdminBreadcrumbInlineCode(decoded, text, locale));
        // The one safe CJK repair is a flanking space; other literal ** is rejected below.
        const emphasisRepaired = repairLiteralEmphasis(decoded, text);
        if (emphasisRepaired !== text) [text, repaired] = [emphasisRepaired, true];
        // These units show as plain text, so a ** the English does not have is only noise.
        if (['frontmatter', 'link_title', 'jsx_attr'].includes(unit.type) && !decoded.includes('**') && text.includes('**')) {
          [text, repaired] = [text.replaceAll('**', ''), true];
        }
        if (tableCellCount(decoded) !== tableCellCount(text)) reasons.push('table_shape');
        if (text.split('\n').length !== decoded.split('\n').length) reasons.push('line_count');
        if (unit.type !== 'paragraph' && text.includes('\n')) reasons.push('non_paragraph_newline');
        issues = unitIssues({ source: decoded, translation: text, locale, file: target, messages: entry.app_messages });
        reasons.push(...new Set(issues.filter(issue => STRUCTURAL_ISSUE_CODES.has(issue.code)).map(issue => issue.code)));
        reasons.push(...findRenderIssues(decoded, text));
        const kept = boldLabels(decoded).filter(label => pageTranslatedLabels.has(label) && text.includes(`**${label}**`));
        if (kept.length) reasons.push(`page_label_untranslated (${kept.join(', ')})`);
      } else {
        const sourcePlaceholders = (decoded.match(/\{[^{}]*\}/g) ?? []).sort();
        const translatedPlaceholders = (text.match(/\{[^{}]*\}/g) ?? []).sort();
        if (JSON.stringify(sourcePlaceholders) !== JSON.stringify(translatedPlaceholders)) reasons.push('placeholders');
      }
      const reworded = appMessages.filter(message => !sameMessage(text, entry.app_messages[message]));
      reasons.push(...reworded.map(message => `app_message_reworded (${message})`));
      if (!(kind === 'json' && decoded.includes('|'))) {
        if (!sourceNumbersKept(decoded, text, locale)) reasons.push('numbers');
      }
      if (text.trim() === '') reasons.push('empty');
      // The former product name is banned in translations unless the English unit itself
      // carries it (the one historical mention on "Is WCPOS right for you?").
      if (text.includes('WooCommerce POS') && !decoded.includes('WooCommerce POS')) reasons.push('WooCommerce POS');
      if (reasons.length) {
        report.rejected += 1;
        report.rejected_details.push({ target, unit: id, reason: reasons.join(', ') });
        continue;
      }
      const codes = [...new Set(issues.filter(issue => !STRUCTURAL_ISSUE_CODES.has(issue.code)).map(issue => issue.code))];
      if (text === decoded) codes.push('identical');
      if (repaired) codes.push('emphasis_repaired');
      if (codes.length) {
        report.warnings += 1;
        report.warning_details.push({ target, unit: id, codes });
      }
      translations.set(index, text);
      accepted[hash] = text;
      if (text === decoded && !saved.same?.includes(hash)) (saved.same ??= []).push(hash);
      report.applied += 1;
    }

    // Every translated row (accepted or reused) clears its attempt unless the file is rejected.
    const translatedKeys = [...translations.keys()].map(index => keys[index]);
    let complete = units.every((_unit, index) => translations.has(index));
    let fileRejected = false;
    let out;
    if (complete) {
      if (kind === 'json') out = applyJsonTranslations(english, translations);
      else {
        out = applyDocsMdxTranslations(parsed, new Map(units.map((unit, index) => [unit.id, translations.get(index)])));
        // The unit-level fix above cannot see parens split across units (table cell, <br />).
        out = out.replace(/（\s*(`[^`\n]+`)\s*）/g, '($1)');
        out = applyStableHeadingAnchorsFromSource(english, out, existing);
        out = canonicalizeDescriptionQuoting(out).content;
        const reasons = [];
        if (!validateFrontmatter(out).valid || findTrailingBackslashValues(out).length) reasons.push('frontmatter');
        // Not protected_term_removed: every unit with a product name was checked above or when it was
        // recovered, text outside units is copied unchanged, and a quoted app message may leave the name out.
        reasons.push(...new Set(validateDocsMdxStructure(english, out, target, locale)
          .filter(issue => STRUCTURAL_ISSUE_CODES.has(issue.code) && issue.code !== 'protected_term_removed').map(issue => issue.code)));
        if (existing && missingPreservedHeadingAnchors(english, out, existing)
          .filter(anchor => english.includes(anchor)).length) reasons.push('missing_preserved_anchors');
        const propHits = findUntranslatedProps(english, out);
        if (propHits.length > 0) reasons.push(`untranslated_props (${propHits.join(', ')})`);
        if (isStub(english, out, locale)) reasons.push('stub');
        if (findLeftoverProse(english, out).length >= 3) reasons.push('leftover_prose');
        if (findMissingSections(english, out).length >= 1) reasons.push('missing_sections');
        reasons.push(...findRenderIssues(english, out));
        if (reasons.length) {
          complete = false;
          fileRejected = true;
          report.rejected += 1;
          report.rejected_details.push({ target, unit: null, reason: reasons.join(', ') });
        }
      }
    }
    candidates.push({ entry, english, existing, out, complete, accepted, translatedKeys, fileRejected, quoting });
  }

  const proposed = new Map(candidates.filter(item => item.complete && item.out !== item.existing)
    .map(item => [item.entry.target, item.out]));
  const checkedSources = new Set();
  for (const { entry, english } of candidates) {
    if (entry.kind !== 'mdx' || !proposed.has(entry.target) || checkedSources.has(entry.source)) continue;
    checkedSources.add(entry.source);
    const dropped = LOCALES.some(locale => {
      const target = sourceToTranslatedPath(entry.source, locale);
      let content = proposed.get(target);
      if (content === undefined && fs.existsSync(path.join(rootDir, target))) {
        content = fs.readFileSync(path.join(rootDir, target), 'utf8');
      }
      return content === undefined || isStub(english, content, locale);
    });
    if (dropped) report.sources_held_back.push(entry.source);
  }

  const writes = [];
  for (const { entry, out, existing, complete, accepted, translatedKeys, fileRejected, quoting } of candidates) {
    const saved = state[entry.target];
    if (!fileRejected) for (const key of translatedKeys) delete saved.attempts?.[key];
    // The attempts are settled here, so this covers every way a unit can park in this run.
    for (const { key, unit, messages } of quoting) {
      if (saved.attempts?.[key] >= QUARANTINE_AFTER) parked.set(`${entry.target} ${unit}`, { target: entry.target, unit, messages });
    }
    if (!Object.keys(saved.attempts ?? {}).length) delete saved.attempts;
    const held = proposed.has(entry.target) && report.sources_held_back.includes(entry.source);
    if (complete && !held) {
      saved.source = entry.source_blob;
      delete saved.partial;
      if (out !== existing) writes.push({ path: entry.target, content: out });
    } else {
      if (fileRejected) delete saved.partial;
      else Object.assign(saved.partial ??= {}, accepted);
      report.files_incomplete.push(entry.target);
    }
  }
  for (const [target, saved] of Object.entries(state)) {
    if (!previousTargets.has(target) && saved.source === undefined
      && !saved.same?.length && !Object.keys(saved.partial ?? {}).length
      && !Object.keys(saved.attempts ?? {}).length) delete state[target];
  }
  report.files_written = writes.map(write => write.path);
  report.app_messages_parked = [...parked.values()].sort((a, b) => (a.target === b.target
    ? Number(a.unit.slice(1)) - Number(b.unit.slice(1)) : a.target < b.target ? -1 : 1));
  return { writes, state, report };
}

function failedAttemptsState({ rootDir, plan }) {
  const state = readState(rootDir);
  for (const [target, saved] of Object.entries(applyResults({ rootDir, plan, results: [] }).state)) {
    if (saved.attempts) (state[target] ??= {}).attempts = saved.attempts;
  }
  return state;
}

function runCli(argv) {
  const options = { '--root': path.resolve(__dirname, '../..') };
  const required = ['--plan', '--results', '--report', '--report-md'];
  for (let index = 0; index < argv.length; index += 1) {
    const option = argv[index];
    if (![...required, '--root', '--failed-state'].includes(option)) throw new Error(`Unknown argument: ${option}`);
    const value = argv[++index];
    if (!value || value.startsWith('-')) throw new Error(`Missing value for ${option}`);
    options[option] = path.resolve(value);
  }
  for (const option of options['--failed-state'] ? ['--plan'] : required) {
    if (!options[option]) throw new Error(`${option} is required`);
  }
  const rootDir = options['--root'];
  const plan = JSON.parse(fs.readFileSync(options['--plan'], 'utf8'));
  if (options['--failed-state']) {
    fs.mkdirSync(path.dirname(options['--failed-state']), { recursive: true });
    fs.writeFileSync(options['--failed-state'], serializeState(failedAttemptsState({ rootDir, plan })));
    return;
  }
  const results = [];
  const resultsDir = options['--results'];
  const files = fs.existsSync(resultsDir) ? fs.readdirSync(resultsDir).sort() : [];
  for (const file of files.filter(file => file.endsWith('.json'))) {
    try { results.push(JSON.parse(fs.readFileSync(path.join(resultsDir, file), 'utf8'))); } catch { /* Missing or invalid results remain pending. */ }
  }
  const { writes, state, report } = applyResults({ rootDir, plan, results });
  for (const write of writes) {
    const file = path.join(rootDir, write.path);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, write.content);
  }
  writeState(rootDir, state);
  const { applied, rejected, warnings, missing } = report;
  const counts = new Map();
  for (const file of report.files_written) {
    const locale = plan.targets.find(entry => entry.target === file).locale;
    counts.set(locale, (counts.get(locale) ?? 0) + 1);
  }
  const markdown = [
    `Applied: ${applied}; rejected: ${rejected}; warnings: ${warnings}; missing: ${missing}; files written: ${writes.length}; incomplete: ${report.files_incomplete.length}; quarantined: ${plan.quarantined?.length ?? 0}; held: ${plan.held_unaligned?.length ?? 0}.`,
    '', '| Locale | Files written |', '| --- | --- |',
    ...[...counts].map(([locale, count]) => `| ${locale} | ${count} |`),
    '', '## Rejected units', '', '| Target | Unit | Reason |', '| --- | --- | --- |',
    ...report.rejected_details.slice(0, 50).map(item => `| ${item.target} | ${item.unit ?? 'file'} | ${item.reason} |`),
    '', '## Warnings', '', '| Target | Unit | Codes |', '| --- | --- | --- |',
    ...report.warning_details.slice(0, 50).map(item => `| ${item.target} | ${item.unit} | ${item.codes.join(', ')} |`),
    '', '## Quarantined units', '', '| Target | Unit | Attempts | English |', '| --- | --- | --- | --- |',
    ...(plan.quarantined ?? []).slice(0, 50).map(item => `| ${item.target} | ${item.unit} | ${item.attempts} | ${item.source.slice(0, 120).replaceAll('|', '\\|').replaceAll('\n', ' ')} |`),
    '', '## Parked units that quote an app message', '', '| Target | Unit | Message |', '| --- | --- | --- |',
    ...report.app_messages_parked.flatMap(item => item.messages
      .map(message => `| ${item.target} | ${item.unit} | ${message.replaceAll('|', '\\|').replaceAll('\n', ' ')} |`)),
    '', '## Held (English unchanged, units unaligned)', '', '| Target | Unaligned |', '| --- | --- |',
    ...(plan.held_unaligned ?? []).slice(0, 50).map(item => `| ${item.target} | ${item.unaligned} |`),
    '', '## Held-back sources', '', ...report.sources_held_back.map(source => `- ${source}`), '',
  ].join('\n');
  for (const [file, content] of [[options['--report'], JSON.stringify(report, null, 2) + '\n'], [options['--report-md'], markdown]]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  const parked = report.app_messages_parked;
  process.stdout.write(JSON.stringify({ applied, rejected, warnings, missing, files: writes.length, incomplete: report.files_incomplete.length,
    app_messages_parked: { count: parked.length, files: [...new Set(parked.map(item => item.target))] } }) + '\n');
}

if (require.main === module) {
  try {
    runCli(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

module.exports = { applyResults, asciiUnpairedParens, failedAttemptsState, runCli };
