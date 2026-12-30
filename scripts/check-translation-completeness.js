#!/usr/bin/env node

/**
 * Translation Completeness Gate
 *
 * A fast, API-free CI guard that fails when a translation ships untranslated
 * English. It exists because the translation pipeline had two silent failure
 * modes that shipped English to non-English readers undetected:
 *
 *   1. User-facing JSX prop values (question=, title=, alt=, label=, ...) were
 *      never translated — the translator was told to "keep props".
 *   2. Whole prose blocks (and entire files) were left in English when a
 *      translation step failed, because the block merger falls back to the
 *      English source with no completeness check.
 *   3. A translation can be fully localized and the right length, yet be a
 *      faithful render of an OLDER revision of the source — missing whole
 *      sections that were added to English later. The prose checks above all
 *      pass (it is not English, not a stub), so the drift is silent. We catch
 *      it by comparing heading anchors ({#slug}): an anchor the source has and
 *      the translation lacks means a section went missing — a "stale" file.
 *
 * This script compares each translated .mdx against its English source and
 * flags content that is byte-identical English where it should be localized, or
 * structurally behind the source.
 *
 * Usage:
 *   node scripts/check-translation-completeness.js --changed   # files changed vs BASE_REF (default origin/main)
 *   node scripts/check-translation-completeness.js --all       # every translation
 *   node scripts/check-translation-completeness.js i18n/de/.../file.mdx [...]
 *
 * Exits non-zero when violations are found (so it can gate a PR / translation run).
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { findRenderIssues, literalEmphasisRuns, misplacedEmphasisRuns, plainTextMarkupRuns } = require('./docs-translation/render-check');

const LOCALES = ['es', 'fr', 'de', 'nl', 'ja', 'pt-BR', 'ko', 'it', 'ar', 'hi-IN', 'zh-CN'];
const CJK = new Set(['zh-CN', 'ja', 'ko']);
// JSX attributes whose values render as visible UI text and MUST be translated.
const TEXT_PROPS = ['alt', 'title', 'description', 'label', 'question', 'summary', 'placeholder'];
// A translation shorter than this fraction of its source (when the source is
// substantial) is almost certainly a stub / truncated.
const STUB_MIN_RATIO = { default: 0.35, cjk: 0.25 };
const STUB_MIN_SOURCE_CHARS = 600;
// Tolerate up to this many incidental identical prose lines (e.g. a language
// name that is spelled the same in both languages) before failing a file.
const PROSE_FAIL_THRESHOLD = 3;
// A translation missing at least this many heading anchors that its source has
// is stale (behind the source revision). One is enough: every heading carries an
// explicit {#slug} that is preserved verbatim across locales, so a missing slug
// is a missing section, not a translation artifact.
const STALE_FAIL_THRESHOLD = 1;
// Audit queue shaping (--audit-json only; see buildTranslationAudit). Env-
// overridable so a one-off run can widen scope, e.g. AUDIT_EXCLUDE='(?!)' to
// translate everything including the deprecated version.
//
// Deprioritization is legacy-scheme error pages ONLY (API/DB/PY/SY + digits):
// those ~60 boilerplate pages still queue behind hand-written guides. New-scheme
// registry pages (SYNC101, AUTH201, …) ride the normal queue because the app
// deep-links to them (wcpos/monorepo#1152, ruling A1.3).
// version-0.4.x is superseded and no longer built, so it should not queue for
// translation. version-2.x queues since 2026-11-09: it is the default site after
// docs#587 and Paul asked for its translations on release day (supersedes the
// 2026-11-07 English-only hold, wcpos/roadmap#543). The pattern matches the docs
// path and the matching version-<x>.json sidebar file.
const AUDIT_EXCLUDE_DEFAULT = 'version-0\\.4\\.x';
// Docs sidebar/category label source files, e.g.
// i18n/en/docusaurus-plugin-content-docs/version-1.x.json. These carry the
// collapsible category labels (Receipts, Hardware, …) and get key-level
// completeness checking against a freshly regenerated English baseline.
const SIDEBAR_JSON_RE = /docusaurus-plugin-content-docs\/version-[^/]+\.json$/;
const AUDIT_DEPRIORITIZE_DEFAULT = '/error-codes/(API|DB|PY|SY)\\d';

// ---------------------------------------------------------------------------
// Path mapping
// ---------------------------------------------------------------------------

function getSourcePath(translatedPath) {
  let m = translatedPath.match(/i18n\/[^/]+\/docusaurus-plugin-content-docs\/(version-[^/]+\/.+)$/);
  if (m) return path.posix.join('versioned_docs', m[1]);
  m = translatedPath.match(/i18n\/[^/]+\/docusaurus-plugin-content-docs\/current\/(.+)$/);
  if (m) return path.posix.join('docs', m[1]);
  return null;
}

function sourceToTranslatedPath(sourcePath, locale) {
  let m = sourcePath.match(/^versioned_docs\/(.+)$/);
  if (m) return `i18n/${locale}/docusaurus-plugin-content-docs/${m[1]}`;
  m = sourcePath.match(/^docs\/(.+)$/);
  if (m) return `i18n/${locale}/docusaurus-plugin-content-docs/current/${m[1]}`;
  return null;
}

function localeOf(translatedPath) {
  const m = translatedPath.match(/i18n\/([^/]+)\//);
  return m ? m[1] : null;
}

// ---------------------------------------------------------------------------
// Text extraction
// ---------------------------------------------------------------------------

const countLetters = (s) => (s.match(/[A-Za-z]/g) || []).length;
const countWords = (s) => (s.match(/[A-Za-z]{3,}/g) || []).length;

// Significant English prose: multi-word *with whitespace*, so single
// hyphenated identifiers (e.g. `wp-emoji-styles`) are not treated as prose.
function isSignificantProse(text) {
  return /\s/.test(text) && countLetters(text) >= 8 && countWords(text) >= 2;
}

// Prop/title values that are correctly identical across every locale — product,
// platform and distribution-channel names, and literal runtime error strings the
// app shows verbatim — so an exact match is NOT a translation leak. Without this,
// the gate flags them and a translation run repeatedly re-translates the file
// (a proper noun can't be "translated"), looping forever and drifting the rest of
// the file. Keep tight and exact-match so genuine leaks still surface.
const UNTRANSLATED_PROP_ALLOWLIST = new Set([
  'iOS (TestFlight)',
  'Mac (Intel)',
  'Mac (Apple Silicon)',
  'Android (Beta)',
  'Stripe Terminal',
  'SumUp Terminal',
  'Vipps MobilePay',
  // Terminal payment-gateway extension names, used verbatim as LinkCard titles on extensions/index.
  'Square Terminal',
  'PayPal Reader (Zettle)',
  'Mollie Terminal',
  'Mercado Pago Terminal',
  'Windcave Terminal',
  'PayArc Terminal',
  'Authorize.net Tap to Pay',
  'Smart Coupons',
  'StoreApps Smart Coupons',
  'ATUM Multi-Inventory',
  'WCPOS ATUM Integration',
  'WCPOS Polylang',
  'WCPOS WPML',
  'WCPOS WP Multilang',
  'WCPOS StoreApps Smart Coupons',
  // The paid product's name, used verbatim as a RequirementItem label on 2.x payment/gateways/square-terminal and reference/gateway-template.
  'WCPOS Pro',
  "Cannot read properties of undefined (reading 'data')",
  // Third-party WooCommerce plugin/extension names — listed verbatim (e.g. on
  // settings/wp-admin/customer-tax-ids) because they are the exact names a user
  // searches for in the plugin directory; translating them would be wrong.
  'WooCommerce EU VAT Number',
  'EU VAT for WooCommerce (WPFactory)',
  'WooCommerce Germanized / Germanized Pro',
  'Brazilian Market on WooCommerce / Extra Checkout Fields for Brazil',
  'NIF/CIF Spain',
  // The 2.x plugin names listed on settings/wp-admin/customer-tax-ids.
  'WPFactory EU/UK VAT Manager',
  'NIF/CIF Spain for WooCommerce',
  // WooCommerce REST API: a product/feature name, not prose.
  'WooCommerce REST API',
  // WooCommerce Tax: the automated-tax plugin's product name, used verbatim as a
  // LinkCard title and RequirementItem label on integrations/*.
  'WooCommerce Tax',
  // Cloud-print provider / firmware / service names — brand identifiers a user
  // matches verbatim in printer firmware or a hosted dashboard; translating
  // them would be wrong. Kept English in every locale (see receipts/cloud-printing).
  'Star CloudPRNT',
  'Star Online',
  'Star Document Markup',
  'Epson Server Direct Print',
  // Epson printer feature names, LinkCard titles on 2.x hardware/printers/printed-once-then-stopped.
  'Epson Secure Printing',
  'Server Direct Print',
  'PrintNode',
  // Receipt template and template engine names, FeatureCard titles on 2.x receipts/index.
  'Minimal / Modern',
  'PHP (Legacy)',
  // Default WordPress theme names, referenced in troubleshooting (switch to a
  // stock theme to isolate plugin conflicts).
  'Twenty Twenty-Four',
  'Twenty Twenty-Five',
  'Twenty Twenty-Three',
]);

// Reduce a line to its human-readable prose, stripping markup that is meant to
// be identical across locales (code, paths, tags, technical attributes).
function lineToProse(line) {
  const parts = [];
  const attrRe = new RegExp(`\\b(?:${TEXT_PROPS.join('|')})\\s*=\\s*"([^"]*)"`, 'g');
  let a;
  while ((a = attrRe.exec(line))) {
    if (!UNTRANSLATED_PROP_ALLOWLIST.has(a[1])) parts.push(a[1]);
  }
  let s = line
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ') // {/* jsx comment */}
    .replace(/<!--[\s\S]*?-->/g, ' ') // <!-- html comment -->
    .replace(/`[^`]*`/g, ' ') // inline code
    .replace(/'[^'\s]*'/g, ' ') // space-free single-quoted machine tokens ('#store', 'store.name') — prose apostrophes span spaces and are untouched
    .replace(/\b[\w-]+\s*=\s*("[^"]*"|\{\{[^}]*\}\}|\{[^}]*\})/g, ' ') // attribute fragments
    .replace(/\]\(([^)]*)\)/g, '] ') // markdown link target
    .replace(/<[^>]+>/g, ' ') // jsx/html tags
    .replace(/\{#[^}]*\}/g, ' ') // {#anchor}
    .replace(/^[\s>#*\-|0-9.]+/, ' ') // leading markdown markers
    .replace(/[[\]|*_~>#]/g, ' '); // residual punctuation
  parts.push(s);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

// Body lines excluding frontmatter, code fences and imports.
function bodyLines(text) {
  const lines = text.split('\n');
  const out = [];
  let inFrontmatter = false;
  let frontmatterDone = false;
  let inFence = false;
  let inTemplateLiteral = false; // inside a JSX {`...`} template-literal child (e.g. <Recipe>{`...`}</Recipe>)
  let inPropArray = false; // inside a multi-line JSX prop array (e.g. fields={[ ... ]})
  let inComment = false; // inside a multi-line MDX {/* ... */} comment
  let inExport = false; // inside a multi-line top-level `export` block (ends at a blank line)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!frontmatterDone && i === 0 && line.trim() === '---') {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (line.trim() === '---') {
        inFrontmatter = false;
        frontmatterDone = true;
      }
      continue;
    }
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    // Multi-line MDX comment ({/* … */} over several lines) is not prose.
    if (inComment || (line.trim().startsWith('{/*') && !line.includes('*/}'))) {
      inComment = !line.includes('*/}');
      continue;
    }
    // Multi-line top-level ESM export is code; MDX ends it at the next blank line,
    // which stays in the output like any other blank line.
    if (inExport || (/^export\s/.test(line) && !line.trim().endsWith(';'))) {
      inExport = line.trim() !== '';
      if (inExport) continue;
    }
    // JSX code containers hold machine content (template snippets, data props),
    // not prose — skipping them mirrors the fenced-code rule above.
    if (inTemplateLiteral) {
      if (line.includes('`}')) inTemplateLiteral = false;
      continue;
    }
    if (inPropArray) {
      if (/\]\}/.test(line)) inPropArray = false;
      continue;
    }
    if (line.includes('{`') && !line.slice(line.indexOf('{`') + 2).includes('`}')) {
      inTemplateLiteral = true;
      continue;
    }
    // Named machine-data props only — field indexes and sample-receipt data that
    // stay byte-identical across locales by design. Other arrays (zones, keys,
    // summary, …) carry user-facing labels and must stay visible to the prose check.
    if (/\b(?:fields|facsimile|preview|segments)=\s*\{\[/.test(line) && !/\]\}/.test(line)) {
      inPropArray = true;
      continue;
    }
    if (/^\s*import\s/.test(line)) continue;
    out.push(line);
  }
  return out;
}

// All user-facing JSX text-prop values in a document.
function textPropValues(text) {
  const out = [];
  for (const line of bodyLines(text)) {
    for (const prop of TEXT_PROPS) {
      const re = new RegExp(`\\b${prop}\\s*=\\s*"([^"]*)"`, 'g');
      let m;
      while ((m = re.exec(line))) out.push({ prop, value: m[1].trim() });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Checks (pure, unit-testable)
// ---------------------------------------------------------------------------

// CommonMark image/link title tooltips: ![alt](url "title") and [text](url (title)).
// Docusaurus renders these as user-facing hover tooltips, so an untranslated title
// is the same "ships English" leak as an untranslated JSX prop. textPropValues only
// matches title="…"/alt="…" attribute syntax, so capture the CommonMark form here.
function markdownTitleValues(text) {
  const out = [];
  for (const line of bodyLines(text)) {
    const re = /\]\(\s*\S+\s+(?:(["'])((?:\\.|(?!\1).)*)\1|\(((?:\\.|[^\\)])*)\))\s*\)/g;
    let m;
    while ((m = re.exec(line))) out.push((m[2] ?? m[3]).trim());
  }
  return out;
}

// JSX text-prop values and CommonMark image/link titles left identical to the
// English source (multi-word).
function findUntranslatedProps(sourceContent, translatedContent) {
  const sourceValues = new Set([
    ...textPropValues(sourceContent).map((p) => p.value),
    ...markdownTitleValues(sourceContent),
  ]);
  const hits = [];
  const flag = (label, value) => {
    if (
      value &&
      !UNTRANSLATED_PROP_ALLOWLIST.has(value) &&
      sourceValues.has(value) &&
      /\s/.test(value) &&
      countWords(value) >= 2
    ) {
      hits.push(label);
    }
  };
  for (const { prop, value } of textPropValues(translatedContent)) {
    flag(`${prop}="${value}"`, value);
  }
  for (const value of markdownTitleValues(translatedContent)) {
    flag(`title="${value}"`, value);
  }
  return [...new Set(hits)];
}

// Prose lines left byte-identical to the English source.
function findLeftoverProse(sourceContent, translatedContent) {
  const sourceProse = new Set();
  const sourceLines = new Set(); // every source line's prose, to tell a translated table
  for (const line of bodyLines(sourceContent)) {
    const p = lineToProse(line);
    sourceLines.add(p);
    if (isSignificantProse(p) && !UNTRANSLATED_PROP_ALLOWLIST.has(p)) sourceProse.add(p);
  }
  // Rows of a translated table block (some row, typically the header, differs from every
  // source line) are skipped: identical cells there are often correct, and untranslated_table_cell
  // checks partly translated rows. A wholly English table is checked like any other line.
  const hits = [];
  const lines = bodyLines(translatedContent);
  const isRow = (l) => l.trim().startsWith('|');
  let skipBlock = false;
  for (const [i, line] of lines.entries()) {
    if (isRow(line) && (i === 0 || !isRow(lines[i - 1]))) {
      let end = i;
      while (end < lines.length && isRow(lines[end])) end++;
      skipBlock = lines.slice(i, end).some((l) => !sourceLines.has(lineToProse(l)));
    }
    if (isRow(line) && skipBlock) continue;
    const p = lineToProse(line);
    if (isSignificantProse(p) && !UNTRANSLATED_PROP_ALLOWLIST.has(p) && sourceProse.has(p)) hits.push(p);
  }
  return [...new Set(hits)];
}

// Explicit heading anchors ({#slug}) in a document's body. Every section heading
// in the corpus carries one (`## Foo {#foo}`) and the slug is kept verbatim when
// translated, so the anchor set is a structural fingerprint of a page's sections
// that is comparable across locales. bodyLines() already drops frontmatter, code
// fences and imports; inline code is stripped here so examples like `{{#lines}}`
// are not counted as section anchors.
function headingAnchors(text) {
  const out = new Set();
  for (const line of bodyLines(text)) {
    const withoutInlineCode = line.replace(/`[^`]*`/g, '');
    const m = /^\s{0,3}#{1,6}\s+.*\{#([A-Za-z0-9_-]+)\}\s*(?:#+\s*)?$/.exec(withoutInlineCode);
    if (m) out.add(m[1]);
  }
  return out;
}

// Sections that exist in the current source but are missing from a translation of
// an older revision. Returns the source anchors absent from the translation — but
// ONLY when the translation has a net heading deficit (fewer headings than the
// source). The net check is what makes this robust: a heading's explicit slug can
// legitimately differ between locales when it is auto-derived from heading text
// rather than preserved verbatim (EN `## F.A.Q. {#faq}` vs a translation that
// slugs to {#f-a-q}; apostrophes and slashes do the same). A pure rename keeps the
// count equal (deficit 0) and must NOT be flagged, or a translation run would loop forever
// re-translating a page that is actually current. Only a genuinely dropped section
// lowers the count. A translation may also legitimately ADD anchors (e.g. an
// explicit slug on its title); those make the deficit negative and are ignored.
function findMissingSections(sourceContent, translatedContent) {
  const src = headingAnchors(sourceContent);
  if (src.size === 0) return [];
  const tr = headingAnchors(translatedContent);
  if (src.size - tr.size < STALE_FAIL_THRESHOLD) return [];
  return [...src].filter((slug) => !tr.has(slug));
}

// True when a translation is suspiciously short relative to a substantial source.
function isStub(sourceContent, translatedContent, locale) {
  if (sourceContent.length < STUB_MIN_SOURCE_CHARS) return false;
  const ratio = translatedContent.length / sourceContent.length;
  const min = CJK.has(locale) ? STUB_MIN_RATIO.cjk : STUB_MIN_RATIO.default;
  return ratio < min;
}

// Evaluate one translated file. Returns
// { file, untranslatedProps, leftoverProse, stub, missingSections, renderIssues }, where
// missingSections is the array of source heading anchors absent from the
// translation (non-empty only when the translation has a net heading deficit)
// and renderIssues the render-check codes (literal ** / __ / * / _, bold or italics on the
// wrong words, ** in frontmatter or a JSX attribute, MDX that fails to parse).
function evaluateFile(translatedPath, readFile = (p) => fs.readFileSync(p, 'utf8')) {
  const sourcePath = getSourcePath(translatedPath);
  const locale = localeOf(translatedPath);
  if (!sourcePath || !fs.existsSync(sourcePath) || !fs.existsSync(translatedPath)) {
    return { file: translatedPath, locale, sourcePath, skipped: true };
  }
  const source = readFile(sourcePath);
  const translated = readFile(translatedPath);
  return {
    file: translatedPath,
    locale,
    sourcePath,
    untranslatedProps: findUntranslatedProps(source, translated),
    leftoverProse: findLeftoverProse(source, translated),
    stub: isStub(source, translated, locale),
    missingSections: findMissingSections(source, translated),
    renderIssues: /\.mdx?$/.test(translatedPath) ? findRenderIssues(source, translated) : [],
  };
}

// Locales missing a (non-stub) translation for an English source that is
// already translated elsewhere — i.e. a dropped locale.
function findDroppedLocales(
  sourcePath,
  readFile = (p) => fs.readFileSync(p, 'utf8'),
  allowedMissingLocales = new Set()
) {
  if (!fs.existsSync(sourcePath)) return [];
  const source = readFile(sourcePath);
  const present = [];
  const missing = [];
  for (const locale of LOCALES) {
    const tp = sourceToTranslatedPath(sourcePath, locale);
    if (tp && fs.existsSync(tp)) {
      if (isStub(source, readFile(tp), locale)) missing.push(`${locale} (stub)`);
      else present.push(locale);
    } else if (!allowedMissingLocales.has(locale)) {
      missing.push(locale);
    }
  }
  // Only a problem if the doc is translated in some locales but not others.
  if (present.length === 0 || missing.length === 0) return [];
  return missing;
}

function deletedChangedLocales(files) {
  const bySource = new Map();
  for (const file of files) {
    const sourcePath = getSourcePath(file);
    const locale = localeOf(file);
    if (!sourcePath || !locale || !fs.existsSync(sourcePath) || fs.existsSync(file)) continue;
    if (!bySource.has(sourcePath)) bySource.set(sourcePath, new Set());
    bySource.get(sourcePath).add(locale);
  }
  return bySource;
}

// ---------------------------------------------------------------------------
// File discovery
// ---------------------------------------------------------------------------

function gitChangedTranslationFiles(baseRef) {
  const out = execFileSync('git', ['diff', '--name-only', `${baseRef}...HEAD`, '--', 'i18n/**/*.mdx'], {
    encoding: 'utf8',
  });
  return out.split('\n').map((l) => l.trim()).filter(Boolean);
}

function allTranslationFiles() {
  const out = execFileSync(
    'git',
    ['ls-files', 'i18n/*/docusaurus-plugin-content-docs/**/*.mdx'],
    { encoding: 'utf8' }
  );
  return out.split('\n').map((l) => l.trim()).filter(Boolean);
}

// All English source docs that are in scope for translation. Scoped to
// `versioned_docs/**` — `docs/` holds unversioned/internal
// material (e.g. superpowers specs) that is not part of the published, translated corpus.
function allSourceDocs(
  listFiles = (dirs) =>
    execFileSync('git', ['ls-files', ...dirs], { encoding: 'utf8' })
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
) {
  return listFiles(['versioned_docs']).filter((f) => /\.mdx?$/.test(f));
}

// Source docs that are missing, stubbed, or stale in at least one locale — the
// input for a translation run. Uses the same missing/stub/stale
// definition as the completeness gate, so a translation run and the PR gate never
// disagree about what "incomplete" means.
function listIncompleteSources({
  readFile = (p) => fs.readFileSync(p, 'utf8'),
  existsSync = fs.existsSync,
  sources,
} = {}) {
  const srcList = sources || allSourceDocs();
  const incomplete = [];
  for (const source of srcList) {
    if (!existsSync(source)) continue;
    const sourceContent = readFile(source);
    const gaps = [];
    for (const locale of LOCALES) {
      const tp = sourceToTranslatedPath(source, locale);
      if (!tp) continue;
      if (!existsSync(tp)) {
        gaps.push(locale);
      } else {
        const translated = readFile(tp);
        if (isStub(sourceContent, translated, locale)) gaps.push(`${locale} (stub)`);
        else if (findMissingSections(sourceContent, translated).length >= STALE_FAIL_THRESHOLD)
          gaps.push(`${locale} (stale)`);
      }
    }
    if (gaps.length) incomplete.push({ source, gaps });
  }
  return incomplete;
}


function allEnglishJsonSourceFiles(
  listFiles = (dirs) =>
    execFileSync('git', ['ls-files', ...dirs], { encoding: 'utf8' })
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
) {
  return listFiles(['i18n/en']).filter((f) => f.endsWith('.json'));
}

function jsonSourceToTranslatedPath(sourcePath, locale) {
  if (!sourcePath.startsWith('i18n/en/')) return null;
  return sourcePath.replace(/^i18n\/en\//, `i18n/${locale}/`);
}

function parseJsonOrNull(content) {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

// Docusaurus chrome translations (sidebar/category labels, navbar, footer) live in
// i18n/<locale>/.../*.json as { key: { message, description } }. A translation file
// can EXIST yet be behind its English source — e.g. after the sidebar is restructured
// the category keys change, but the per-locale files keep the old key set, so the new
// buckets fall back to English in the UI. Existence alone (missing_json) does not catch
// this. Returns the English keys whose message is absent or empty in the translation —
// the sidebar analogue of findMissingSections for .mdx. We only flag source→translation
// drops, never extra keys the translation carries, so a translation is never re-forwarded
// for keys English no longer has.
function findMissingJsonKeys(sourceContent, translatedContent) {
  const src = parseJsonOrNull(sourceContent);
  const tr = parseJsonOrNull(translatedContent);
  if (!src || typeof src !== 'object') return [];
  if (!tr || typeof tr !== 'object') return Object.keys(src);
  const messageOf = (entry) => (entry && typeof entry === 'object' ? entry.message : entry);
  return Object.keys(src).filter((key) => {
    if (messageOf(src[key]) == null || messageOf(src[key]) === '') return false; // nothing to translate
    const m = messageOf(tr[key]);
    return m == null || m === '';
  });
}

// Repair-queue severity tiers (--audit-json ordering only). Within a priority
// group, fix what *looks broken* before what is merely *not yet translated*:
//   0 — looks broken: raw English renders inside an otherwise-localized page
//       (untranslated UI props / leftover English prose). Most visible to readers.
//   1 — not translated: the whole page/file falls back to English (missing / stub).
//   2 — drift: a localized page is behind the source revision (stale / incomplete JSON).
const AUDIT_SEVERITY_LOOKS_BROKEN = new Set(['untranslated_props', 'english_prose']);
const AUDIT_SEVERITY_NOT_TRANSLATED = new Set(['missing', 'stub', 'missing_json']);
function auditSeverityRank(entry) {
  let rank = 2;
  for (const reasons of Object.values(entry.locales)) {
    for (const reason of reasons) {
      if (AUDIT_SEVERITY_LOOKS_BROKEN.has(reason)) return 0;
      if (AUDIT_SEVERITY_NOT_TRANSLATED.has(reason)) rank = 1;
    }
  }
  return rank;
}

// buildTranslationAudit feeds --audit-json, consumed by translation-audit-report.yml.
// Two knobs shape the audit's queue (these do not affect the PR gate):
//   - excludeSource(source): drop a source entirely. Default skips the deprecated
//     version-0.4.x docs — not worth re-translating a superseded version.
//   - priority(source): lower sorts first within the otherwise-alphabetical queue.
//     Default pushes the ~60 boilerplate error-code reference pages behind the
//     hand-written content guides so the high-value pages translate first.
// Within each priority group entries are then ordered by auditSeverityRank, so a
// page that renders raw English (untranslated props / leftover prose) is repaired
// before one that is merely missing, and missing before stale drift.
function buildTranslationAudit({
  readFile = (p) => fs.readFileSync(p, 'utf8'),
  existsSync = fs.existsSync,
  sources,
  jsonSources,
  locales = LOCALES,
  excludeSource = () => false,
  priority = () => 0,
} = {}) {
  const bySource = new Map();
  const add = (source, locale, reason) => {
    if (!bySource.has(source)) bySource.set(source, { source, locales: {} });
    const entry = bySource.get(source);
    if (!entry.locales[locale]) entry.locales[locale] = [];
    if (!entry.locales[locale].includes(reason)) entry.locales[locale].push(reason);
  };

  const srcList = sources || allSourceDocs();
  for (const source of srcList) {
    if (!existsSync(source) || excludeSource(source)) continue;
    const sourceContent = readFile(source);
    for (const locale of locales) {
      const tp = sourceToTranslatedPath(source, locale);
      if (!tp) continue;
      if (!existsSync(tp)) {
        add(source, locale, 'missing');
        continue;
      }
      const translated = readFile(tp);
      if (isStub(sourceContent, translated, locale)) add(source, locale, 'stub');
      if (findUntranslatedProps(sourceContent, translated).length > 0) add(source, locale, 'untranslated_props');
      if (findLeftoverProse(sourceContent, translated).length >= PROSE_FAIL_THRESHOLD) add(source, locale, 'english_prose');
      if (findMissingSections(sourceContent, translated).length >= STALE_FAIL_THRESHOLD) add(source, locale, 'stale');
    }
  }

  const jsonList = jsonSources || allEnglishJsonSourceFiles();
  for (const source of jsonList) {
    if (!existsSync(source) || excludeSource(source)) continue;
    // Key-level completeness needs a trustworthy (freshly regenerated) English
    // baseline. This change refreshes only the docs sidebar/category source
    // (docusaurus-plugin-content-docs/version-*.json), so the incomplete_json
    // check is scoped to it; the other chrome files (code.json, navbar/footer)
    // keep the existence-only missing_json check until their EN baseline is
    // likewise refreshed.
    const checkKeyCompleteness = SIDEBAR_JSON_RE.test(source);
    const sourceContent = checkKeyCompleteness ? readFile(source) : null;
    for (const locale of locales) {
      const tp = jsonSourceToTranslatedPath(source, locale);
      if (!tp) continue;
      if (!existsSync(tp)) {
        add(source, locale, 'missing_json');
      } else if (checkKeyCompleteness && findMissingJsonKeys(sourceContent, readFile(tp)).length > 0) {
        add(source, locale, 'incomplete_json');
      }
    }
  }

  return [...bySource.values()].sort(
    (a, b) =>
      priority(a.source) - priority(b.source) ||
      auditSeverityRank(a) - auditSeverityRank(b) ||
      a.source.localeCompare(b.source)
  );
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function main(argv = process.argv.slice(2), env = process.env) {
  if (argv.includes('--audit-json')) {
    const excludeRe = new RegExp(env.AUDIT_EXCLUDE || AUDIT_EXCLUDE_DEFAULT);
    const deprioritizeRe = new RegExp(env.AUDIT_DEPRIORITIZE || AUDIT_DEPRIORITIZE_DEFAULT);
    process.stdout.write(
      JSON.stringify(
        buildTranslationAudit({
          excludeSource: (s) => excludeRe.test(s),
          priority: (s) => (deprioritizeRe.test(s) ? 1 : 0),
        })
      )
    );
    return 0;
  }

  // Print the source docs that have a gap in any locale as a JSON array on stdout.
  // Always exits 0 — this mode reports, it does not gate.
  if (argv.includes('--list-incomplete-sources')) {
    const incomplete = listIncompleteSources();
    process.stdout.write(JSON.stringify(incomplete.map((entry) => entry.source)));
    return 0;
  }

  let files = [];
  const explicit = [];
  for (const arg of argv) {
    if (arg === '--changed') files = gitChangedTranslationFiles(env.BASE_REF || 'origin/main');
    else if (arg === '--all') files = allTranslationFiles();
    else if (!arg.startsWith('-')) explicit.push(arg);
  }
  if (explicit.length) files = explicit;

  if (files.length === 0) {
    console.log('No translation files to check.');
    return 0;
  }

  const allowedDroppedLocalesBySource = deletedChangedLocales(files);
  const problems = [];
  const checkedSources = new Set();
  const droppedBySource = [];
  let checked = 0;

  for (const file of files) {
    const r = evaluateFile(file);
    if (r.skipped) {
      if (r.sourcePath && !checkedSources.has(r.sourcePath)) {
        checkedSources.add(r.sourcePath);
        const dropped = findDroppedLocales(r.sourcePath, undefined, allowedDroppedLocalesBySource.get(r.sourcePath));
        if (dropped.length) droppedBySource.push({ source: r.sourcePath, dropped });
      }
      continue;
    }
    checked++;
    const fileProblems = [];
    if (r.untranslatedProps.length) {
      fileProblems.push(
        `untranslated UI prop value(s): ${r.untranslatedProps.slice(0, 5).join(' | ')}` +
          (r.untranslatedProps.length > 5 ? ` (+${r.untranslatedProps.length - 5} more)` : '')
      );
    }
    if (r.stub) fileProblems.push('appears to be a stub / truncated (far shorter than source)');
    if (r.leftoverProse.length >= PROSE_FAIL_THRESHOLD) {
      fileProblems.push(
        `${r.leftoverProse.length} English prose line(s) left untranslated, e.g. "${r.leftoverProse[0].slice(0, 70)}"`
      );
    }
    if (r.missingSections.length >= STALE_FAIL_THRESHOLD) {
      fileProblems.push(
        `stale: ${r.missingSections.length} section(s) in the English source are missing here ` +
          `(translation of an older revision), e.g. {#${r.missingSections[0]}}`
      );
    }
    if (r.renderIssues.includes('mdx_parse')) {
      fileProblems.push('renders wrong (mdx_parse): the file no longer parses as MDX');
    }
    for (const [code, findRuns, what] of [
      ['literal_emphasis', literalEmphasisRuns, 'literal **, __ or *'],
      ['misplaced_emphasis', misplacedEmphasisRuns, 'bold or italics on the wrong words'],
      ['plain_text_markup', plainTextMarkupRuns, 'literal ** in frontmatter or a JSX attribute'],
    ]) {
      if (!r.renderIssues.includes(code)) continue;
      // Name the lines of the markers so a hand fix can go straight to them.
      const translated = fs.readFileSync(r.file, 'utf8');
      const lines = [...new Set(findRuns(translated).filter((run) => run.offset !== null)
        .map((run) => translated.slice(0, run.offset).split('\n').length))];
      const shown = findRuns(translated).some((run) => run.marker === '_') ? 'literal **, __, * or _' : what;
      fileProblems.push(
        `renders wrong (${code}): ${shown} at line ${lines.slice(0, 5).join(', ')}` +
          (lines.length > 5 ? ` (+${lines.length - 5} more)` : '')
      );
    }
    if (fileProblems.length) problems.push({ file: r.file, issues: fileProblems });

    // Check the implicated source for dropped locales (once per source).
    if (r.sourcePath && !checkedSources.has(r.sourcePath)) {
      checkedSources.add(r.sourcePath);
      const dropped = findDroppedLocales(r.sourcePath, undefined, allowedDroppedLocalesBySource.get(r.sourcePath));
      if (dropped.length) droppedBySource.push({ source: r.sourcePath, dropped });
    }
  }

  if (problems.length === 0 && droppedBySource.length === 0) {
    console.log(`✅ Translation completeness OK (${checked} file(s) checked).`);
    return 0;
  }

  console.error('\n❌ Translation completeness check failed.\n');
  for (const p of problems) {
    console.error(`• ${p.file}`);
    for (const issue of p.issues) console.error(`    - ${issue}`);
  }
  for (const d of droppedBySource) {
    console.error(`• ${d.source}`);
    console.error(`    - translated in some locales but missing/stub in: ${d.dropped.join(', ')}`);
  }
  console.error(
    '\nThese render as English to non-English readers, or are behind the English' +
      '\nsource. Translate the flagged content (including JSX prop values like' +
      '\nquestion=/title=/alt=), bring stale files up to the current revision, and re-run.\n'
  );
  return 1;
}

module.exports = {
  AUDIT_EXCLUDE_DEFAULT,
  AUDIT_DEPRIORITIZE_DEFAULT,
  LOCALES,
  TEXT_PROPS,
  UNTRANSLATED_PROP_ALLOWLIST,
  getSourcePath,
  sourceToTranslatedPath,
  localeOf,
  lineToProse,
  bodyLines,
  textPropValues,
  markdownTitleValues,
  isSignificantProse,
  findUntranslatedProps,
  findLeftoverProse,
  headingAnchors,
  findMissingSections,
  isStub,
  findDroppedLocales,
  deletedChangedLocales,
  allSourceDocs,
  allEnglishJsonSourceFiles,
  jsonSourceToTranslatedPath,
  findMissingJsonKeys,
  buildTranslationAudit,
  auditSeverityRank,
  listIncompleteSources,
  evaluateFile,
  main,
};

if (require.main === module) {
  process.exit(main());
}
