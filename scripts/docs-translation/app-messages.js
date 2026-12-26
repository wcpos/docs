const fs = require('fs');
const path = require('path');

const MESSAGES_PATH = 'scripts/docs-translation/app-messages.json';

// Case, quote and apostrophe style, spacing and direction marks may follow the sentence around a message.
function normalise(text, doubleQuote = '') {
  return text.normalize('NFC').toLowerCase()
    .replace(/["“”„«»「」『』]/g, doubleQuote)
    .replace(/[‘’‚‛ʼ′´]/g, "'")
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim();
}

const withoutFullStop = text => normalise(text).replace(/[.。।]$/, '').trim();

const withDoubleQuotes = text => normalise(text.replace(/«\s*([^«»]*?)\s*»/g, '«$1»'), '"');

// The message must fill a bold or quoted span: a mere occurrence also passes a longer label, or a
// reworded quotation when the right words stand in the prose. Marks inside the message may be dropped.
function sameMessage(text, wanted) {
  const found = withDoubleQuotes(text);
  return wanted.some(message => [withDoubleQuotes(message).replace(/[.。।]$/, '').trim(), withoutFullStop(message)]
    .some(whole => ['*', '"', "'"].some(mark => ['', '.', '。', '।']
      .some(stop => found.includes(`${mark}${whole}${stop}${mark}`)))));
}

const wholeMessages = new WeakMap();

// Only a whole bold or double-quoted span quotes the app; the same words in plain prose do not.
const quotedSpans = source => [/\*\*([^*]+)\*\*/g, /"([^"]+)"/g, /“([^“”]+)”/g]
  .flatMap(pattern => [...source.matchAll(pattern)]
    .map(match => ({ start: match.index, end: match.index + match[0].length, whole: withoutFullStop(match[1]) })));

function quotedMessages(source, messages) {
  const spans = new Set(quotedSpans(source).map(span => span.whole));
  if (!spans.size) return [];
  // Normalising every message for every unit made a run minutes longer, so it is done once per message list.
  if (!wholeMessages.has(messages)) wholeMessages.set(messages, Object.keys(messages).map(message => [message, withoutFullStop(message)]));
  return wholeMessages.get(messages).filter(([, whole]) => spans.has(whole)).map(([message]) => message);
}

// The source with the spans that quote these messages blanked out, as quotedMessages finds them.
function withoutQuotedMessages(source, messages) {
  const wholes = new Set(messages.map(withoutFullStop));
  const chars = source.split('');
  for (const { start, end, whole } of quotedSpans(source)) if (wholes.has(whole)) chars.fill(' ', start, end);
  return chars.join('');
}

function readMessages(rootDir) {
  const file = path.join(rootDir, MESSAGES_PATH);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).messages : {};
}

// The messages enforced for one locale: translated there, and not pinned by glossary.json, which wins.
// A few messages differ only in case or a full stop but have different translations. A quote matches
// all of them, so each carries the texts of all: demanding every one would reject any translation.
function messagesForLocale(messages, locale, glossary) {
  const pinned = new Set(Object.keys(glossary[locale] ?? {}).map(withoutFullStop));
  const texts = new Map();
  const enforced = Object.keys(messages).filter(english => {
    const whole = withoutFullStop(english);
    if (!messages[english][locale]?.length || pinned.has(whole)) return false;
    texts.set(whole, [...new Set([...(texts.get(whole) ?? []), ...messages[english][locale]])].sort());
    return true;
  });
  return Object.fromEntries(enforced.map(english => [english, texts.get(withoutFullStop(english))]));
}

// The 1.x pages describe an older app, whose wording app-messages.json does not hold.
const describesCurrentApp = source => /^versioned_docs\/version-2\.x\/.*\.mdx?$/.test(source);

module.exports = {
  MESSAGES_PATH, sameMessage, quotedMessages, withoutQuotedMessages, readMessages, messagesForLocale, describesCurrentApp,
};
