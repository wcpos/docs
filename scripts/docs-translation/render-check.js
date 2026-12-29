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

// Literal markers and bold/italic nodes in text order, each with the block that holds it.
function scanEmphasis(text) {
  let tree;
  try { tree = parseMdx(text); } catch { return null; }
  const literal = [];
  const nodes = [];
  const walk = (node, parentBlock, ancestors) => {
    const start = node.position?.start?.offset;
    const end = node.position?.end?.offset;
    if (node.type === 'text') {
      // Escapes and entities shift text offsets; report those runs without a position.
      const aligned = start !== undefined && text.slice(start, end) === node.value;
      // A single _ is left out: identifiers are full of them.
      for (const match of node.value.matchAll(/\*+|_{2,}/g)) {
        literal.push({ marker: match[0].slice(0, 2), offset: aligned ? start + match.index : null, length: match[0].length, block: parentBlock });
      }
    }
    const block = INLINE_NODES.has(node.type) ? parentBlock : node;
    const marker = NODE_MARKERS[node.type];
    if (marker) nodes.push({ marker, start, end, block, nested: ancestors.includes(marker) });
    for (const child of node.children ?? []) walk(child, block, marker ? [...ancestors, marker] : ancestors);
  };
  walk(tree, tree, []);
  return { literal, nodes };
}

function literalEmphasisRuns(text) {
  return scanEmphasis(text)?.literal.map(({ marker, offset, length }) => ({ marker, offset, length })) ?? null;
}

// Bold inside bold or italics inside italics: a closer that could not close became an opener.
function misplacedEmphasisRuns(text) {
  return scanEmphasis(text)?.nodes.filter(node => node.nested).map(({ marker, start }) => ({ marker, offset: start })) ?? null;
}

function findRenderIssues(source, translation) {
  const english = scanEmphasis(source);
  if (english === null) return [];
  const translated = scanEmphasis(translation);
  if (translated === null) return ['mdx_parse'];
  const exceeds = pick => ['**', '__', '*'].some(marker =>
    pick(translated).filter(run => run.marker === marker).length > pick(english).filter(run => run.marker === marker).length);
  const issues = [];
  if (exceeds(scan => scan.literal)) issues.push('literal_emphasis');
  if (exceeds(scan => scan.nodes.filter(node => node.nested))) issues.push('misplaced_emphasis');
  return issues;
}

function classify(char) {
  if (char === undefined || /\s/u.test(char)) return 'space';
  return /[\p{P}\p{S}]/u.test(char) ? 'punct' : 'other';
}

function repairLiteralEmphasis(source, translation) {
  const issues = findRenderIssues(source, translation);
  if (!issues.length || issues.includes('mdx_parse') || misplacedEmphasisRuns(source).length) return translation;
  const { literal, nodes } = scanEmphasis(translation);
  const delimiters = [
    ...literal.filter(run => run.offset !== null).map(run => ({ ...run, end: run.offset + run.length })),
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

module.exports = { parseMdx, literalEmphasisRuns, misplacedEmphasisRuns, findRenderIssues, repairLiteralEmphasis };
