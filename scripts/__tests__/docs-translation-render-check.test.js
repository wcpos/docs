const fs = require('fs');
const path = require('path');
const { parseDocsMdxUnits } = require('../docs-translation/mdx-units');
const { decodeDocsUnitSource } = require('../docs-translation/recover');
const { parseMdx, findRenderIssues, literalEmphasisRuns, misplacedEmphasisRuns, plainTextMarkupRuns, repairLiteralEmphasis } = require('../docs-translation/render-check');

const FIXTURES = path.join(__dirname, 'fixtures/render-check');
const SOURCE = 'versioned_docs/version-1.x/getting-started/is-wcpos-right-for-you.mdx';
const fixture = name => fs.readFileSync(path.join(FIXTURES, `is-wcpos-right-for-you.${name}.mdx`), 'utf8');
function units(text) {
  const parsed = parseDocsMdxUnits(SOURCE, text);
  return parsed.units.map(unit => decodeDocsUnitSource(parsed, unit));
}

describe('render-check', () => {
  it('repairs every broken zh-CN unit in the is-wcpos-right-for-you fixture to the hand fix', () => {
    const english = units(fixture('en'));
    const broken = units(fixture('zh-CN.broken'));
    const fixed = units(fixture('zh-CN.fixed'));
    expect([english.length, broken.length, fixed.length]).toEqual([38, 38, 38]);
    expect(broken.map((unit, index) => repairLiteralEmphasis(english[index], unit))).toEqual(fixed);
    expect(broken.filter((unit, index) => unit !== fixed[index])).toHaveLength(9);
  });

  it('flags the broken fixture file and passes the hand-fixed one', () => {
    expect(findRenderIssues(fixture('en'), fixture('zh-CN.broken'))).toEqual(['literal_emphasis']);
    expect(findRenderIssues(fixture('en'), fixture('zh-CN.fixed'))).toEqual([]);
  });

  it('inserts a space before an opener that follows a letter and precedes punctuation', () => {
    expect(repairLiteralEmphasis('Open **"Settings"** now.', '打开**“设置”**页面。')).toBe('打开 **“设置”** 页面。');
  });

  it('leaves an unrepairable literal bold alone and reports it', () => {
    const source = 'when **several orders** differ';
    const translation = 'lorsque **plusieurs commandes ** diffèrent';
    expect(repairLiteralEmphasis(source, translation)).toBe(translation);
    expect(findRenderIssues(source, translation)).toEqual(['literal_emphasis']);
  });

  it('reports mdx_parse only when the English unit parses', () => {
    expect(findRenderIssues('Use the <Badge>Pro</Badge> option.', "Utilisez l'option <Badge>Pro.")).toEqual(['mdx_parse']);
    expect(findRenderIssues('Text {', 'Texte {')).toEqual([]);
  });

  it('ignores Docusaurus heading anchors', () => {
    expect(findRenderIssues('## What is product meta data? {#what-is-product-meta-data}',
      '## Was sind Produkt-Metadaten? {#what-is-product-meta-data}')).toEqual([]);
  });

  it('does not flag literal markers the English already has', () => {
    expect(findRenderIssues('Type ** to start bold.', 'Tapez ** pour commencer le gras.')).toEqual([]);
  });

  it('finds bold on the wrong words and repairs it with one space at each broken marker', () => {
    const source = 'Scan **"A"** or **"B"** codes';
    const broken = '**「A」**または**「B」** を';
    const repaired = '**「A」** または **「B」** を';
    expect(misplacedEmphasisRuns(broken)).toEqual([{ marker: '**', offset: 5 }]);
    expect(findRenderIssues(source, broken)).toEqual(['misplaced_emphasis']);
    expect(repairLiteralEmphasis(source, broken)).toBe(repaired);
    expect(misplacedEmphasisRuns(repaired)).toEqual([]);
    expect(findRenderIssues(source, repaired)).toEqual([]);
  });

  it('leaves markers that already work alone when it repairs their neighbour', () => {
    expect(repairLiteralEmphasis('**For developers:** in the browser **Advanced settings**', '**開発者向け：**ブラウザーの**詳細設定**で'))
      .toBe('**開発者向け：** ブラウザーの**詳細設定**で');
  });

  it('repairs italics the same way', () => {
    const source = 'Shown as *Discovered: …*. *Detected: Epson* or';
    const broken = '*発見：…*として表示。*検出：Epson*または';
    expect(findRenderIssues(source, broken)).toEqual(['literal_emphasis']);
    expect(repairLiteralEmphasis(source, broken)).toBe('*発見：…* として表示。*検出：Epson*または');
  });

  it('reports and repairs a literal single *', () => {
    const source = '*Checking…* is shown.';
    expect(findRenderIssues(source, '*확인 중…*이 표시됩니다.')).toEqual(['literal_emphasis']);
    expect(repairLiteralEmphasis(source, '*확인 중…*이 표시됩니다.')).toBe('*확인 중…* 이 표시됩니다.');
  });

  it('reports only a run nested in its own kind', () => {
    expect(misplacedEmphasisRuns('*a **b** c* and **d *e* f**')).toEqual([]);
    expect(misplacedEmphasisRuns('*a *b* c*')).toEqual([{ marker: '*', offset: 3 }]);
    expect(misplacedEmphasisRuns('Text {')).toBeNull();
  });

  it('accepts a translation that nests as often as the English, and never repairs one', () => {
    const source = 'It asks *"Refund *(amount)*?"*. **Done.** Close it.';
    const nested = 'Fragt *"Erstattung von *(Betrag)*?"*. **Fertig.** Schließen.';
    expect(misplacedEmphasisRuns(nested)).toHaveLength(1);
    expect(findRenderIssues(source, nested)).toEqual([]);
    const broken = '询问 *"退款 *(金额)*?"*。**完成。**关闭。';
    expect(findRenderIssues(source, broken)).toEqual(['literal_emphasis']);
    expect(repairLiteralEmphasis(source, broken)).toBe(broken);
  });

  it('does not flag a literal * the English also shows', () => {
    expect(findRenderIssues('5 * 3 is **15**.', '5 * 3 は**15**です。')).toEqual([]);
  });

  it('leaves wrongly paired bold alone when a space cannot fix it', () => {
    const source = 'Shows **Charge $45.00** and **Charge** below.';
    const broken = '金額（**$45.00を請求 **）とともに**請求**が表示されます。';
    expect(repairLiteralEmphasis(source, broken)).toBe(broken);
    expect(findRenderIssues(source, broken)).toEqual(['misplaced_emphasis']);
  });

  it('reports italics that show their underscores and writes them with *', () => {
    const source = 'The _PHP side_ uses WordPress.';
    const broken = '_PHP 영역_에서는 WordPress를 사용합니다.';
    expect(literalEmphasisRuns(broken)).toEqual([{ marker: '_', offset: 0, length: 1 }, { marker: '_', offset: 7, length: 1 }]);
    expect(findRenderIssues(source, broken)).toEqual(['literal_emphasis']);
    expect(repairLiteralEmphasis(source, broken)).toBe('*PHP 영역*에서는 WordPress를 사용합니다.');
  });

  it('rewrites every italic run of the block, also a _ that opened in the wrong place', () => {
    const source = 'Shown as _just now_, _5 minutes ago_ or _3 hours ago_.';
    const repaired = repairLiteralEmphasis(source, '显示为_刚刚_、_5 分钟前_或_3 小时前_。');
    expect(repaired).toBe('显示为*刚刚*、*5 分钟前*或*3 小时前*。');
    const emphasis = parseMdx(repaired).children[0].children.filter(node => node.type === 'emphasis');
    expect(emphasis.map(node => node.children.map(child => child.value))).toEqual([['刚刚'], ['5 分钟前'], ['3 小时前']]);
  });

  it('adds the space a * needs between a quote and a letter', () => {
    expect(repairLiteralEmphasis('It says _"A"_ there.', '_"A"_라고 표시됩니다.')).toBe('*"A"* 라고 표시됩니다.');
  });

  it.each([
    ['pairs ** and * separately', 'Choose **Refund to *(payment method)***.', '***(支払い方法)*への払い戻し**を選択します。', '***(支払い方法)* への払い戻し**を選択します。'],
    ['does not guess when a paragraph has an odd number of markers', 'Press *"A"* and * there.', '*「가」*와 * 키', '*「가」*와 * 키'],
    ['does not rewrite an odd number of _', '2 * 3 shows _A_ there.', '_가_는 나_는', '_가_는 나_는'],
  ])('%s', (_, source, translation, expected) => {
    expect(repairLiteralEmphasis(source, translation)).toBe(expected);
  });

  it('leaves the _ of code, link targets and identifiers alone, and an odd number of _', () => {
    expect(repairLiteralEmphasis('_A_ in `b_` of [c](/c_) and d_e', '_가_는 `b_`의 [다](/c_) 및 d_e')).toBe('*가*는 `b_`의 [다](/c_) 및 d_e');
    expect(repairLiteralEmphasis('_A_ is here', '가_는 여기')).toBe('가_는 여기');
  });

  it('repairs beside an entity, and never edits beside an escaped marker', () => {
    expect(repairLiteralEmphasis('After 3&nbsp;s, *"A"* shows.', '3&nbsp;초 후 *"A"*가 표시됩니다.')).toBe('3&nbsp;초 후 *"A"* 가 표시됩니다.');
    expect(repairLiteralEmphasis('After 3&nbsp;s, _A_ shows.', '3&nbsp;초 후 _가_가 표시됩니다.')).toBe('3&nbsp;초 후 *가*가 표시됩니다.');
    for (const star of ['\\*', '&#42;']) {
      const broken = `2 ${star} 3은 *"A"*라고 표시됩니다.`;
      expect(findRenderIssues(`2 ${star} 3 shows *"A"* there.`, broken)).toEqual(['literal_emphasis']);
      expect(repairLiteralEmphasis(`2 ${star} 3 shows *"A"* there.`, broken)).toBe(broken);
    }
    // As many raw runs as shown ones, but not the same ones: \_ shows, and &#97;_b reads a_b.
    expect(literalEmphasisRuns('\\_ &#97;_b')).toEqual([{ marker: '_', offset: null, length: 1 }]);
  });

  it('does not report snake_case, or a _ the English also shows', () => {
    expect(literalEmphasisRuns('The snake_case_name key')).toEqual([]);
    expect(findRenderIssues('Set the snake_case_name key', 'snake_case_name 키를 설정')).toEqual([]);
    expect(findRenderIssues('[Fields that start with _](#a)', '[_로 시작하는 필드](#a)')).toEqual([]);
  });

  const page = (description, alt, body = 'Text.') => `---\ndescription: "${description}"\n---\n\n${body}\n\n<Shot alt="${alt}" />\n`;
  it.each([
    ['reports ** in the description', page('Press Check.', 'A till'), page('**Prüfen** drücken.', 'Eine Kasse'), ['plain_text_markup']],
    ['reports ** in an alt text', page('Press Check.', 'The Check button'), page('Prüfen drücken.', 'Die Taste **Prüfen**'), ['plain_text_markup']],
    ['accepts ** the English fields have too', page('Press **Check**.', 'A **till**'), page('**Prüfen** drücken.', 'Eine **Kasse**'), []],
    ['accepts bold in the body', page('Press Check.', 'A till', 'Is **bold**.'), page('Prüfen drücken.', 'Eine Kasse', 'Ist **bold**.'), []],
    ['accepts backticks in an attribute', page('Press Check.', 'The Check button'), page('Prüfen drücken.', 'Die Taste `Prüfen`'), []],
  ])('plain-text fields: %s', (_, source, translation, expected) => {
    expect(findRenderIssues(source, translation)).toEqual(expected);
  });

  it('places a plain-text ** at its frontmatter marker or its attribute', () => {
    const text = page('Press **Check**.', 'A **till**', 'Is **bold**.');
    const alt = text.indexOf('alt=');
    expect(plainTextMarkupRuns(text).map(run => run.offset)).toEqual([text.indexOf('**'), text.indexOf('**.'), alt, alt]);
  });
});
