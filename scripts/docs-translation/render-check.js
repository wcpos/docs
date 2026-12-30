const { createProcessor } = require('@mdx-js/mdx');
const remarkDirective = require('remark-directive').default;
const remarkFrontmatter = require('remark-frontmatter').default;
const remarkGfm = require('remark-gfm').default;

// The same parse stack Docusaurus uses, so a literal ** here is a literal ** on the site.
const processor = createProcessor({ format: 'mdx', remarkPlugins: [remarkFrontmatter, remarkGfm, remarkDirective] });

function parseMdx(text) {
  // Docusaurus strips {#id} heading anchors before MDX sees them; blank them to keep offsets.
  const blanked = text.replace(/[ \t]*\{#[^{}\s]+\}[ \t]*$/gm, match => ' '.repeat(match.length));
  return processor.parse(blanked);
}

const NODE_MARKERS = { strong: '**', emphasis: '*' };
const INLINE_NODES = new Set(['strong', 'emphasis', 'delete', 'link', 'linkReference']);
const JSX_NODES = new Set(['mdxJsxFlowElement', 'mdxJsxTextElement']);

// Runs of markers that show on the page. A _ inside an identifier (snake_case) is not one.
const MARKER_RUNS = /\*+|_{2,}|(?<![A-Za-z0-9_])_|_(?![A-Za-z0-9_])/g;

// Pairs the runs of a text node with those of its raw text; index is null when they do not match up.
function markerRuns(raw, value) {
  const runs = [...value.matchAll(MARKER_RUNS)];
  // Blank the escapes, so \* is no raw run. A numeric entity may stand for a letter, so it counts as one.
  const masked = raw.replace(/\\[!-/:-@[-`{-~]/g, '\0\0').replace(/&#\w+;/g, entity => 'x'.repeat(entity.length));
  const rawRuns = [...masked.matchAll(MARKER_RUNS)];
  const same = rawRuns.length === runs.length && runs.every(([run], index) => run === rawRuns[index][0]);
  return runs.map(([run], index) => ({ run, index: same ? rawRuns[index].index : null }));
}

// Literal markers and bold/italic nodes in text order, each with the block that holds it.
function scanEmphasis(text) {
  let tree;
  try { tree = parseMdx(text); } catch { return null; }
  const literal = [];
  const nodes = [];
  const plain = [];
  const walk = (node, parentBlock, ancestors) => {
    const start = node.position?.start?.offset;
    const end = node.position?.end?.offset;
    if (node.type === 'text') {
      for (const { run, index } of markerRuns(start === undefined ? '' : text.slice(start, end), node.value)) {
        literal.push({ marker: run.slice(0, 2), offset: index === null ? null : start + index, length: run.length, block: parentBlock });
      }
    }
    // Frontmatter and JSX string attributes show as plain text, so a ** there is always literal.
    if (node.type === 'yaml') for (const { index } of node.value.matchAll(/\*{2,}/g)) plain.push({ marker: '**', offset: text.indexOf(node.value, start) + index });
    if (JSX_NODES.has(node.type)) {
      for (const { value, position } of node.attributes.filter(attribute => typeof attribute.value === 'string')) {
        for (const _run of value.matchAll(/\*{2,}/g)) plain.push({ marker: '**', offset: position?.start.offset ?? start });
      }
    }
    const block = INLINE_NODES.has(node.type) ? parentBlock : node;
    const marker = NODE_MARKERS[node.type];
    if (marker) nodes.push({ marker, start, end, block, nested: ancestors.includes(marker) });
    for (const child of node.children ?? []) walk(child, block, marker ? [...ancestors, marker] : ancestors);
  };
  walk(tree, tree, []);
  return { literal, nodes, plain };
}

function literalEmphasisRuns(text) {
  return scanEmphasis(text)?.literal.map(({ marker, offset, length }) => ({ marker, offset, length })) ?? null;
}

// Bold inside bold or italics inside italics: a closer that could not close became an opener.
function misplacedEmphasisRuns(text) {
  return scanEmphasis(text)?.nodes.filter(node => node.nested).map(({ marker, start }) => ({ marker, offset: start })) ?? null;
}

// The ** in frontmatter and JSX string attributes; an attribute run is placed at its attribute.
function plainTextMarkupRuns(text) {
  return scanEmphasis(text)?.plain ?? null;
}

function findRenderIssues(source, translation) {
  const english = scanEmphasis(source);
  if (english === null) return [];
  const translated = scanEmphasis(translation);
  if (translated === null) return ['mdx_parse'];
  const exceeds = pick => ['**', '__', '*', '_'].some(marker =>
    pick(translated).filter(run => run.marker === marker).length > pick(english).filter(run => run.marker === marker).length);
  const issues = [];
  if (exceeds(scan => scan.literal)) issues.push('literal_emphasis');
  if (exceeds(scan => scan.nodes.filter(node => node.nested))) issues.push('misplaced_emphasis');
  if (translated.plain.length > english.plain.length) issues.push('plain_text_markup');
  return issues;
}

function classify(char) {
  if (char === undefined || /\s/u.test(char)) return 'space';
  return /[\p{P}\p{S}]/u.test(char) ? 'punct' : 'other';
}

// A _ cannot open or close beside a letter, a * can: write the italics of a block that shows a _ with *.
function starUnderscores(translation, literal, nodes) {
  const chars = translation.split('');
  for (const block of new Set(literal.filter(run => run.marker === '_').map(run => run.block))) {
    const offsets = [
      ...literal.filter(run => run.block === block && run.marker === '_').map(run => run.offset),
      ...nodes.filter(node => node.block === block && node.marker === '*' && translation[node.start] === '_')
        .flatMap(node => [node.start, node.end - 1])];
    if (offsets.length % 2 === 0 && !offsets.includes(null)) for (const offset of offsets) chars[offset] = '*';
  }
  return chars.join('');
}

function repairLiteralEmphasis(source, translation) {
  const issues = findRenderIssues(source, translation);
  if (!issues.length || issues.includes('mdx_parse') || misplacedEmphasisRuns(source).length) return translation;
  const { literal, nodes } = scanEmphasis(translation);
  const starred = scanEmphasis(source).literal.some(run => run.marker === '_') ? translation : starUnderscores(translation, literal, nodes);
  if (starred !== translation) {
    const repaired = repairLiteralEmphasis(source, starred);
    return findRenderIssues(source, repaired).length === 0 ? repaired : translation;
  }
  const delimiters = [
    ...literal.filter(run => run.offset !== null && run.marker !== '_').map(run => ({ ...run, end: run.offset + run.length })),
    ...nodes.flatMap(({ marker, start, end, block }) => [
      { marker, block, offset: start, end: start + marker.length }, { marker, block, offset: end - marker.length, end }]),
  ].sort((a, b) => a.offset - b.offset);
  const insertions = [];
  for (const delimiter of delimiters) {
    const { offset, end, marker, block } = delimiter;
    // The writer meant the delimiters of one kind in one block as open, close, open, close.
    const group = delimiters.filter(other => other.block === block && (other.marker === '*') === (marker === '*'));
    if (group.length % 2) continue;
    const closes = group.indexOf(delimiter) % 2 === 1;
    // Two code units back covers a surrogate pair; Array.from splits by code point.
    const before = classify(Array.from(translation.slice(Math.max(0, offset - 2), offset)).at(-1));
    const after = classify(Array.from(translation.slice(end, end + 2))[0]);
    // Only the CJK flanking fix: one space between full-width punctuation and a letter.
    if (closes && before === 'punct' && after === 'other') insertions.push(end);
    else if (!closes && before === 'other' && after === 'punct') insertions.push(offset);
  }
  if (!insertions.length) return translation;
  let edited = translation;
  for (const offset of insertions.sort((a, b) => b - a)) edited = `${edited.slice(0, offset)} ${edited.slice(offset)}`;
  return findRenderIssues(source, edited).length === 0 ? edited : translation;
}

module.exports = { parseMdx, literalEmphasisRuns, misplacedEmphasisRuns, plainTextMarkupRuns, findRenderIssues, repairLiteralEmphasis };
