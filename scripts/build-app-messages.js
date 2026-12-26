#!/usr/bin/env node
/**
 * Writes scripts/docs-translation/app-messages.json: the app's own translation of every
 * message of four or more words, which the docs translation run must quote as it is.
 *
 * Usage:  node scripts/build-app-messages.js <tag>      fetch wcpos/translations at the shipped app's tag
 *         node scripts/build-app-messages.js --report   list the version-2.x pages that reword a message
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  MESSAGES_PATH, sameMessage, quotedMessages, readMessages, messagesForLocale, describesCurrentApp,
} = require('./docs-translation/app-messages');
const { parseDocsMdxUnits } = require('./docs-translation/mdx-units');
const { decodeDocsUnitSource, unitKey, recoverTranslations } = require('./docs-translation/recover');
const { readState } = require('./docs-translation/state');
const { sourceToTranslatedPath } = require('./check-translation-completeness');

const ROOT = path.resolve(__dirname, '..');
// docs locale -> app locale directory; copied from scripts/build-ui-glossary.js, which runs when required.
const LOCALES = {
  ar: 'ar', de: 'de', es: 'es', fr: 'fr', 'hi-IN': 'hi_IN', it: 'it_IT', ja: 'ja', ko: 'ko_KR',
  nl: 'nl', 'pt-BR': 'pt_BR', 'zh-CN': 'zh_CN',
};
const BUNDLES = [
  'electron/electron.json', 'monorepo/core.json',
  'woocommerce-pos-pro/wp-admin-analytics.json', 'woocommerce-pos-pro/wp-admin-pro-settings.json',
  'woocommerce-pos-pro/wp-admin-store-edit.json',
  'woocommerce-pos/wp-admin-analytics.json', 'woocommerce-pos/wp-admin-consent.json',
  'woocommerce-pos/wp-admin-settings.json', 'woocommerce-pos/wp-admin-template-editor.json',
  'woocommerce-pos/wp-admin-template-gallery.json',
];
const MIN_WORDS = 4;
const PLACEHOLDER_OR_MARKUP = /\{[^}]*\}|%(?:\d+\$)?[sd]|<\/?\w[^>]*>/;
const MAX_ATTEMPTS = 4;

async function fetchBundle(tag, file, attempt = 1) {
  let bundle;
  try {
    const response = await fetch(`https://raw.githubusercontent.com/wcpos/translations/${tag}/${file}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    bundle = await response.json();
  } catch (error) {
    // raw.githubusercontent throttles bursts; back off rather than fail the build.
    if (attempt >= MAX_ATTEMPTS) throw new Error(`${file}: ${error.message}`);
    await new Promise(resolve => setTimeout(resolve, 250 * 2 ** (attempt - 1)));
    return fetchBundle(tag, file, attempt + 1);
  }
  if (Array.isArray(bundle) || Object.values(bundle).some(value => typeof value !== 'string')) {
    throw new Error(`${file} is not flat key-to-string JSON`);
  }
  return bundle;
}

// pairs: [{ source: English bundle, translations: { docs locale: bundle } }]
function collectMessages(pairs) {
  const found = new Map();
  for (const { source, translations } of pairs) {
    for (const [key, value] of Object.entries(source)) {
      const english = value.trim();
      if (english.split(/\s+/).length < MIN_WORDS || PLACEHOLDER_OR_MARKUP.test(english)) continue;
      for (const [locale, bundle] of Object.entries(translations)) {
        const text = bundle[key]?.trim();
        if (!text) continue;
        if (!found.has(english)) found.set(english, {});
        (found.get(english)[locale] ??= new Set()).add(text);
      }
    }
  }
  return Object.fromEntries([...found.keys()].sort().map(english => [english, Object.fromEntries(
    Object.entries(found.get(english)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([locale, texts]) => [locale, [...texts].sort()]),
  )]));
}

async function build(tag) {
  const pairs = [];
  for (const bundle of BUNDLES) {
    const locales = Object.keys(LOCALES);
    const files = [`source/js/${bundle}`, ...locales.map(locale => `translations/js/${LOCALES[locale]}/${bundle}`)];
    const [source, ...translated] = await Promise.all(files.map(file => fetchBundle(tag, file)));
    pairs.push({ source, translations: Object.fromEntries(locales.map((locale, index) => [locale, translated[index]])) });
  }
  const lines = Object.entries(collectMessages(pairs))
    .map(([english, texts]) => `    ${JSON.stringify(english)}: ${JSON.stringify(texts)}`);
  fs.writeFileSync(path.join(ROOT, MESSAGES_PATH),
    `{\n  "tag": ${JSON.stringify(tag)},\n  "messages": {\n${lines.join(',\n')}\n  }\n}\n`);
  console.log(`Wrote ${lines.length} messages of ${tag} to ${MESSAGES_PATH}`);
}

function report() {
  const git = (...args) => execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const oneLine = text => text.replace(/\s+/g, ' ').trim();
  const messages = readMessages(ROOT);
  const glossary = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/docs-translation/glossary.json'), 'utf8'));
  const state = readState(ROOT);
  const sources = git('ls-files', '-z', 'versioned_docs').split('\0').filter(describesCurrentApp).sort();
  const pages = new Map();
  const readPage = (source, blob) => {
    if (!pages.has(blob)) {
      try {
        const english = git('cat-file', '-p', blob);
        const parsed = parseDocsMdxUnits(source, english);
        const units = parsed.units.map(unit => ({ unit, text: decodeDocsUnitSource(parsed, unit) }))
          .filter(({ text }) => quotedMessages(text, messages).length);
        pages.set(blob, { english, quoting: new Map(units.map(({ unit, text }) => [unitKey(unit, text), text])) });
      } catch { pages.set(blob, null); }
    }
    return pages.get(blob);
  };
  const totals = [];
  const skipped = [];
  for (const locale of Object.keys(LOCALES)) {
    const enforced = messagesForLocale(messages, locale, glossary);
    let total = 0;
    for (const source of sources) {
      const target = sourceToTranslatedPath(source, locale);
      if (!fs.existsSync(path.join(ROOT, target))) continue;
      const page = state[target]?.source ? readPage(source, state[target].source) : null;
      if (!page) {
        skipped.push(target);
        continue;
      }
      if (!page.quoting.size) continue;
      const { translations } = recoverTranslations({
        file: target, locale, oldEnglishPath: source, oldEnglish: page.english, target: fs.readFileSync(path.join(ROOT, target), 'utf8'),
      });
      for (const [key, english] of page.quoting) {
        const text = translations.get(key);
        if (text === undefined) continue;
        for (const message of quotedMessages(english, enforced)) {
          if (sameMessage(text, enforced[message])) continue;
          total += 1;
          console.log([locale, target, message, enforced[message].join(' / '), text].map(oneLine).join('\t'));
        }
      }
    }
    totals.push(`total\t${locale}\t${total}`);
  }
  console.log(totals.join('\n'));
  console.error(`${skipped.length} pages without a usable English blob${skipped.map(target => `\n${target}`).join('')}`);
}

if (require.main === module) {
  const [argument, ...rest] = process.argv.slice(2);
  if (argument === '--report' && !rest.length) report();
  else if (/^\d+(\.\d+)+$/.test(argument ?? '') && !rest.length) {
    build(argument).catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  } else {
    console.error('Usage: node scripts/build-app-messages.js <tag, e.g. 2026.12.7> | --report');
    process.exitCode = 2;
  }
}

module.exports = { collectMessages };
