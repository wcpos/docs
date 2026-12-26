const { parseDocsMdxUnits } = require('./mdx-units');
const { validateDocsMdxStructure, validateProtectedTermsInText } = require('./docs-qa');
const { quotedMessages, sameMessage, withoutQuotedMessages } = require('./app-messages');

const STRUCTURAL_ISSUE_CODES = new Set([
  'code_block_changed', 'import_changed', 'link_url_changed', 'inline_code_changed',
  'inline_code_punctuation_changed', 'inline_code_spacing_changed', 'protected_term_removed',
  'inline_tag_changed',
]);
const CJK_LOCALES = new Set(['ja', 'ko', 'zh-CN']);

function decodeDocsUnitSource(parsed, unit) {
  const { source, range } = unit;
  const before = parsed.source[range.start - 1];
  const after = parsed.source[range.end];
  if (unit.type === 'frontmatter') {
    if (before === '"' && after === '"') {
      const escapes = {
        '0': '\0', a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r',
        e: '\x1b', ' ': ' ', '"': '"', '/': '/', '\\': '\\',
        N: '\u0085', _: '\u00a0', L: '\u2028', P: '\u2029',
      };
      return source.replace(/\\(x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8}|[0abtnvfre "\/\\N_LP])/g, (_match, escape) => (
        escape.length > 1 ? String.fromCodePoint(parseInt(escape.slice(1), 16)) : escapes[escape]
      ));
    }
    return before === "'" && after === "'" ? source.replaceAll("''", "'") : source;
  }
  const quote = unit.attrQuote ?? before ?? '"';
  if (unit.type === 'link_title') {
    return source.replaceAll(`\\${quote}`, quote);
  }
  if (unit.type === 'jsx_attr') {
    if (unit.attrSyntax === 'braced') {
      // Apply escapes only backslashes and the enclosing quote in JS strings.
      return source.replace(/\\([\\"'])/g, (match, char) => char === '\\' || char === quote ? char : match);
    }
    return quote === '"' ? source.replaceAll('&quot;', '"') : source.replaceAll('&#39;', "'");
  }
  return source;
}

function unitKey(unit, decodedSource) {
  return [unit.type, unit.key ?? '', unit.attr ?? '', decodedSource].join('\u0000');
}

function tableCellCount(text) {
  if (!text.trim().startsWith('|')) return 0;
  // Strip code spans with matching backtick runs and escaped characters before counting pipes.
  const withoutCode = text.replace(/(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)|\\[\s\S]/g, '');
  return (withoutCode.match(/\|/g) ?? []).length;
}

function unitFingerprint(unit) {
  // Sorted: a translation may reorder a unit's links, which is still the same unit.
  const urls = Array.from(unit.source.matchAll(/\]\(([^\s)]+)|\b(?:href|src)="([^"]*)"/g), (match) => match[1] ?? match[2]).sort();
  return JSON.stringify([unit.type, unit.key ?? '', unit.attr ?? '', urls, tableCellCount(unit.source)]);
}

function alignUnits(oldUnits, targetUnits) {
  const old = oldUnits.map(unitFingerprint);
  const target = targetUnits.map(unitFingerprint);
  const pairs = [];

  function align(a0, a1, b0, b1) {
    if (a1 - a0 === b1 - b0 && old.slice(a0, a1).every((fingerprint, index) => fingerprint === target[b0 + index])) {
      for (let a = a0; a < a1; a += 1) pairs.push([a, b0 + a - a0]);
      return;
    }
    const oldPositions = new Map();
    const targetPositions = new Map();
    for (let a = a0; a < a1; a += 1) {
      oldPositions.set(old[a], oldPositions.has(old[a]) ? -1 : a);
    }
    for (let b = b0; b < b1; b += 1) {
      targetPositions.set(target[b], targetPositions.has(target[b]) ? -1 : b);
    }
    const matches = [];
    for (const [fingerprint, a] of oldPositions) {
      const b = targetPositions.get(fingerprint);
      if (a !== -1 && b !== undefined && b !== -1) matches.push([a, b]);
    }

    // Track the smallest target index ending each increasing subsequence length.
    const tails = [];
    const previous = [];
    for (let index = 0; index < matches.length; index += 1) {
      let low = 0;
      let high = tails.length;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (matches[tails[middle]][1] < matches[index][1]) low = middle + 1;
        else high = middle;
      }
      previous[index] = low > 0 ? tails[low - 1] : -1;
      tails[low] = index;
    }
    if (tails.length === 0) return;
    const anchors = [];
    for (let index = tails[tails.length - 1]; index !== -1; index = previous[index]) {
      anchors.push(matches[index]);
    }
    anchors.reverse();
    for (const [a, b] of anchors) {
      align(a0, a, b0, b);
      pairs.push([a, b]);
      a0 = a + 1;
      b0 = b + 1;
    }
    align(a0, a1, b0, b1);
  }

  align(0, old.length, 0, target.length);
  return pairs;
}

// Same line count: a line pairs only with its own line, and only when its units match one for one,
// so one line whose unit count changed cannot cost the pairs of every other line.
function alignUnitsByLine(oldParsed, targetParsed) {
  const byLine = (parsed) => {
    const lines = new Map();
    const lineOf = [];
    for (let offset = 0, line = 0; offset <= parsed.source.length; offset += 1) {
      lineOf[offset] = line;
      if (parsed.source[offset] === '\n') line += 1;
    }
    parsed.units.forEach((unit, index) => {
      const line = lineOf[unit.range.start];
      if (!lines.has(line)) lines.set(line, []);
      lines.get(line).push(index);
    });
    return lines;
  };
  const targetLines = byLine(targetParsed);
  const pairs = [];
  for (const [line, oldIndexes] of byLine(oldParsed)) {
    const targetIndexes = targetLines.get(line) ?? [];
    if (oldIndexes.length === targetIndexes.length && oldIndexes.every((a, index) => (
      unitFingerprint(oldParsed.units[a]) === unitFingerprint(targetParsed.units[targetIndexes[index]])
    ))) {
      oldIndexes.forEach((a, index) => pairs.push([a, targetIndexes[index]]));
    }
  }
  return pairs;
}

// Line pairing needs the blank lines at the same indexes too: a shifted line must not pair with its neighbour's translation.
function sameLineShape(a, b) {
  const [linesA, linesB] = [a.split('\n'), b.split('\n')];
  return linesA.length === linesB.length && linesA.every((line, index) => (line.trim() === '') === (linesB[index].trim() === ''));
}

// Arabic writes 1 and 2 as the singular or dual form (دقيقة واحدة "1 minute",
// نطاقين "2 domains"), so an ar translation may drop a standalone 1 or 2. A run
// joined to another digit run by . , : / - (1.11, 4.2, 1/2, 10:1) is not standalone.
function isArabicDroppableNumber(english, match) {
  if (match[0] !== '1' && match[0] !== '2') return false;
  const start = match.index;
  const end = start + match[0].length;
  const joined = (sep, digit) => /[.,:/-]/.test(sep ?? '') && /\d/.test(digit ?? '');
  return !joined(english[start - 1], english[start - 2]) && !joined(english[end], english[end + 1]);
}

// apply.js and recover.js share this rule: every source digit run must appear in the
// translation; extra runs ("three" -> "3") are allowed. In ar a standalone 1 or 2
// may be dropped (see isArabicDroppableNumber).
function sourceNumbersKept(source, translation, locale) {
  const numbers = translation.match(/\d+/g) ?? [];
  // Required runs are matched first, so a translated 1 or 2 is never spent on a droppable one.
  const required = [...source.matchAll(/\d+/g)]
    .filter((match) => !(locale === 'ar' && isArabicDroppableNumber(source, match))).map((match) => match[0]);
  return required.every((number) => {
    const index = numbers.indexOf(number);
    if (index === -1) return false;
    numbers.splice(index, 1);
    return true;
  });
}

// apply.js and recover.js share this rule. The app's own text may leave out a product name,
// so a quoted message whose app text the translation carries does not ask for one.
function unitIssues({ source, translation, locale, file, messages = {} }) {
  const carried = quotedMessages(source, messages).filter((message) => sameMessage(translation, messages[message]));
  return [
    ...validateProtectedTermsInText(withoutQuotedMessages(source, carried), translation, file),
    ...validateDocsMdxStructure(source, translation, file, locale).filter((issue) => issue.code !== 'protected_term_removed'),
  ];
}

// messages: the app messages of this page's locale; without them a product name is always asked for.
function pairLooksRight({ source, translation, locale, file, messages }) {
  if (translation.trim() === '') return false;
  if (tableCellCount(source) !== tableCellCount(translation)) return false;
  const issues = unitIssues({ source, translation, locale, file, messages });
  if (issues.some((issue) => STRUCTURAL_ISSUE_CODES.has(issue.code))) return false;
  if (!sourceNumbersKept(source, translation, locale)) return false;
  if (source.length >= 40) {
    const ratio = translation.length / source.length;
    const [min, max] = CJK_LOCALES.has(locale) ? [0.1, 2] : [0.3, 3];
    if (ratio < min || ratio > max) return false;
  }
  return true;
}

function recoverTranslations({ file, locale, oldEnglishPath, oldEnglish, target, messages }) {
  const oldParsed = parseDocsMdxUnits(oldEnglishPath, oldEnglish);
  const targetParsed = parseDocsMdxUnits(file, target);
  const translations = new Map();
  let paired = 0;
  let rejected = 0;
  const rejectedKeys = new Set();
  let unpairedTarget = targetParsed.units.filter(unit => /\p{L}/u.test(decodeDocsUnitSource(targetParsed, unit))).length;
  const pairs = sameLineShape(oldEnglish, target)
    ? alignUnitsByLine(oldParsed, targetParsed)
    : alignUnits(oldParsed.units, targetParsed.units);
  for (const [oldIndex, targetIndex] of pairs) {
    const oldUnit = oldParsed.units[oldIndex];
    const source = decodeDocsUnitSource(oldParsed, oldUnit);
    const key = unitKey(oldUnit, source);
    const translation = decodeDocsUnitSource(targetParsed, targetParsed.units[targetIndex]);
    unpairedTarget -= Number(/\p{L}/u.test(translation));
    if (pairLooksRight({ source, translation, locale, file, messages })) {
      if (!translations.has(key)) translations.set(key, translation);
      paired += 1;
    } else {
      rejected += 1;
      rejectedKeys.add(key);
    }
  }
  // Every old-English key: worklist tells "English changed" from "unchanged but not aligned";
  // a rejected pair is neither, its existing translation is re-translated.
  const oldKeys = new Set(oldParsed.units.map((unit) => unitKey(unit, decodeDocsUnitSource(oldParsed, unit))));
  return { translations, paired, rejected, unpairedTarget, oldKeys, rejectedKeys };
}

module.exports = {
  decodeDocsUnitSource, unitKey, unitFingerprint, alignUnits, pairLooksRight, tableCellCount,
  recoverTranslations, STRUCTURAL_ISSUE_CODES, CJK_LOCALES, isArabicDroppableNumber, sourceNumbersKept, unitIssues,
};
