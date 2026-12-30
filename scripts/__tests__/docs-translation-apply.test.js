const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { applyResults, asciiUnpairedParens, failedAttemptsState, runCli } = require('../docs-translation/apply');
const { parseDocsMdxUnits } = require('../docs-translation/mdx-units');
const { decodeDocsUnitSource, unitKey } = require('../docs-translation/recover');
const { readState, serializeState, writeState, unitHash, STATE_PATH } = require('../docs-translation/state');
const { QUARANTINE_AFTER } = require('../docs-translation/worklist');
const {
  LOCALES, sourceToTranslatedPath, findUntranslatedProps, findLeftoverProse,
  findMissingSections, isStub,
} = require('../check-translation-completeness');
const { validateFrontmatter } = require('../validate-frontmatter');

const SOURCE = 'versioned_docs/version-1.x/guide.mdx';
const TARGET = sourceToTranslatedPath(SOURCE, 'de');
const ENGLISH = '---\ntitle: "Store guide"\ndescription: "Read the store guide"\n---\n\n# Manage your store\n\nOpen the settings page to configure your store.\n\nRun `wcpos sync` to update your store.\n\nVisit [support](https://example.test/help) for more information.\n';
const TEXTS = [
  'Shop-Anleitung', 'Anleitung: den "Shop" einrichten', 'Verwalten Sie Ihren Shop',
  'Öffnen Sie die Einstellungen, um Ihren Shop einzurichten.',
  'Führen Sie `wcpos sync` aus, um Ihren Shop zu aktualisieren.',
  'Besuchen Sie den [Support](https://example.test/help) für weitere Informationen.',
];
const GERMAN = `---\ntitle: "${TEXTS[0]}"\ndescription: "Anleitung: den \\"Shop\\" einrichten"\n---\n\n# ${TEXTS[2]} {#manage-your-store}\n\n${TEXTS.slice(3).join('\n\n')}\n`;
const ENTRY = { target: TARGET, source: SOURCE, locale: 'de', kind: 'mdx', status: 'translate',
  source_blob: 'new-blob', pending: [0, 1, 2, 3, 4, 5], reused: {}, reasons: { missing: 6 } };
let rootDir;

function write(file, content) {
  const absolute = path.join(rootDir, file);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, typeof content === 'string' ? content : JSON.stringify(content));
}
function read(file) {
  return fs.readFileSync(path.join(rootDir, file), 'utf8');
}
function siblings(content = GERMAN) {
  for (const locale of LOCALES.filter(locale => locale !== 'de')) write(sourceToTranslatedPath(SOURCE, locale), content);
}
function result(texts = TEXTS, target = TARGET, locale = 'de') {
  return { locale, files: { [target]: Object.fromEntries(texts.map((text, i) => [`u${i}`, text])) } };
}
function apply(entry = ENTRY, results = [result()]) {
  return applyResults({ rootDir, plan: { targets: [entry] }, results });
}
function mdxHash(index, source = ENGLISH) {
  const parsed = parseDocsMdxUnits(SOURCE, source);
  return unitHash(unitKey(parsed.units[index], decodeDocsUnitSource(parsed, parsed.units[index])));
}

beforeEach(() => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-apply-'));
  write(SOURCE, ENGLISH);
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(rootDir, { recursive: true, force: true });
});

describe('applyResults MDX', () => {
  it.each([false, true])('requires matching table shape (row: %s)', (isRow) => {
    const english = '| **Exclude sale items** | Skips items already on sale | No extra discount |';
    const row = '| **Reduzierte Artikel ausschließen** | Überspringt bereits reduzierte Artikel | Kein zusätzlicher Rabatt |';
    const prose = '**Reduzierte Artikel ausschließen** — Überspringt bereits reduzierte Artikel ohne zusätzlichen Rabatt.';
    write(SOURCE, english + '\n');
    siblings(row + '\n');
    const output = apply({ ...ENTRY, pending: [0] }, [result([isRow ? row : prose])]);
    expect(output.report).toMatchObject({ applied: isRow ? 1 : 0, rejected: isRow ? 0 : 1 });
    expect(output.report.rejected_details).toEqual(isRow ? [] : [
      { target: TARGET, unit: 'u0', reason: 'table_shape' },
    ]);
    expect(output.writes).toEqual(isRow ? [{ path: TARGET, content: row + '\n' }] : []);
  });

  it('rebuilds by unit position with English anchors and a quoted description, without writing', () => {
    siblings();
    const plan = { targets: [ENTRY] };
    const results = [result()];
    const inputs = JSON.stringify({ plan, results });
    const output = applyResults({ rootDir, plan, results });
    expect(output.writes).toEqual([{ path: TARGET, content: GERMAN }]);
    expect(output.state[TARGET]).toEqual({ source: 'new-blob' });
    expect(output.report).toEqual({ applied: 6, rejected: 0, warnings: 0, missing: 0,
      files_written: [TARGET], files_incomplete: [], sources_held_back: [], rejected_details: [], warning_details: [], app_messages_parked: [] });
    expect(validateFrontmatter(output.writes[0].content).valid).toBe(true);
    expect(findUntranslatedProps(ENGLISH, GERMAN)).toEqual([]);
    expect(findLeftoverProse(ENGLISH, GERMAN)).toEqual([]);
    expect(findMissingSections(ENGLISH, GERMAN)).toEqual([]);
    expect(isStub(ENGLISH, GERMAN, 'de')).toBe(false);
    expect(fs.existsSync(path.join(rootDir, TARGET))).toBe(false);
    expect(fs.existsSync(path.join(rootDir, STATE_PATH))).toBe(false);
    expect(JSON.stringify({ plan, results })).toBe(inputs);
  });

  it('rejects a page whose frontmatter value ends in a backslash', () => {
    siblings();
    const output = apply(ENTRY, [result(['Shop-Anleitung\\', ...TEXTS.slice(1)])]);
    expect(output.writes).toEqual([]);
    expect(output.report.rejected_details).toContainEqual({ target: TARGET, unit: null, reason: expect.stringContaining('frontmatter') });
    expect(output.report.files_incomplete).toContain(TARGET);
  });

  it('restores a changed non-breadcrumb inline code span and accepts the unit', () => {
    siblings();
    const texts = [...TEXTS];
    texts[4] = texts[4].replace('wcpos sync', 'wcpos synchronisieren');
    expect(apply(ENTRY, [result(texts)]).writes).toEqual([{ path: TARGET, content: GERMAN }]);
  });

  it.each([['30 days', '3 日'], ['Port 8080', 'Port 80']])('rejects changed MDX numbers: %s', (english, translated) => {
    write(SOURCE, ENGLISH.replace('Open the settings page to configure your store.', english));
    const texts = [...TEXTS];
    texts[3] = translated;
    const output = apply(ENTRY, [result(texts)]);
    expect(output.writes).toEqual([]);
    expect(output.report.rejected_details).toEqual([{ target: TARGET, unit: 'u3', reason: 'numbers' }]);
    expect(output.report).toMatchObject({ applied: 5, rejected: 1 });
  });

  function applySingle(english, translated, locale) {
    write(SOURCE, english + '\n');
    for (const sibling of LOCALES) write(sourceToTranslatedPath(SOURCE, sibling), GERMAN);
    const target = sourceToTranslatedPath(SOURCE, locale);
    return { target, output: apply({ ...ENTRY, target, locale, pending: [0] }, [result([translated], target, locale)]) };
  }

  it.each([
    ['Wait 1 minute.', 'انتظر دقيقة واحدة.'],
    ['Use 2FA on 2 domains.', 'استخدم المصادقة الثنائية على نطاقين.'],
    ['Wait 1 minute, then install version 1.11.', 'انتظر دقيقة واحدة، ثم ثبّت الإصدار 1.11.'],
  ])('accepts an Arabic translation that drops a standalone 1 or 2: %s', (english, translated) => {
    const { target, output } = applySingle(english, translated, 'ar');
    expect(output.report).toMatchObject({ applied: 1, rejected: 0 });
    expect(output.writes).toEqual([{ path: target, content: translated + '\n' }]);
  });

  it.each([
    ['Wait 3 minutes.', 'انتظر بضع دقائق.'],
    ['Wait 12 minutes.', 'انتظر بضع دقائق.'],
    ['Install Version 4.2 now.', 'ثبّت الإصدار 4 الآن.'],
    ['Install version 1.11 now.', 'ثبّت الإصدار 11 الآن.'],
    ['Use 1/2 of the space.', 'استخدم 1 من المساحة.'],
  ])('still rejects other missing Arabic numbers: %s', (english, translated) => {
    const { target, output } = applySingle(english, translated, 'ar');
    expect(output.report.rejected_details).toEqual([{ target, unit: 'u0', reason: 'numbers' }]);
    expect(output.writes).toEqual([]);
  });

  it('still rejects a missing standalone 2 outside Arabic', () => {
    const { target, output } = applySingle('Use 2 domains.', 'Nutzen Sie Domains.', 'de');
    expect(output.report.rejected_details).toEqual([{ target, unit: 'u0', reason: 'numbers' }]);
    expect(output.writes).toEqual([]);
  });

  it.each([
    ['You can apply more than one coupon to an order.', '1つの注文に複数のクーポンを適用できます。'],
    ['Two 10% coupons stack to 19% off (not 20%).', '10%のクーポンを2つ重ねると19%割引になります（20%ではありません）。'],
    ['Single-use promo', '1回限りのプロモーション'],
  ])('accepts added Japanese digit runs: %s', (english, translated) => {
    write(SOURCE, english + '\n');
    for (const locale of LOCALES) write(sourceToTranslatedPath(SOURCE, locale), GERMAN);
    const target = sourceToTranslatedPath(SOURCE, 'ja');
    const output = apply({ ...ENTRY, target, locale: 'ja', pending: [0] }, [result([translated], target, 'ja')]);
    expect(output.report).toMatchObject({ applied: 1, rejected: 0 });
    expect(output.writes).toEqual([{ path: target, content: translated + '\n' }]);
  });

  it.each(LOCALES)('normalizes full-width parentheses around inline code for %s', locale => {
    write(SOURCE, 'Your exact domain (`yourstore.com`)\n');
    for (const sibling of LOCALES) write(sourceToTranslatedPath(SOURCE, sibling), GERMAN);
    const target = sourceToTranslatedPath(SOURCE, locale);
    const output = apply({ ...ENTRY, target, locale, pending: [0] }, [result(['正確なドメイン（`yourstore.com`）'], target, locale)]);
    expect(output.report).toMatchObject({ applied: 1, rejected: 0 });
    expect(output.writes).toEqual([{ path: target, content: '正確なドメイン(`yourstore.com`)\n' }]);
  });

  it('keeps English parens around inline code in a split table row', () => {
    const english = '| Element | Notes |\n| --- | --- |\n| `<receipt>` | Required.<br />`paper-width` (`48`) |\n';
    write(SOURCE, english);
    const units = parseDocsMdxUnits(SOURCE, english).units.map(unit => unit.source);
    expect(units).not.toContain('(');
    expect(units).not.toContain(') |');
    for (const sibling of LOCALES) write(sourceToTranslatedPath(SOURCE, sibling), GERMAN);
    const target = sourceToTranslatedPath(SOURCE, 'ja');
    const texts = units.map(text => ({ '| Element | Notes |': '| 要素 | 備考 |', '| Required.': '| 必須。' })[text] ?? text);
    const output = apply({ ...ENTRY, target, locale: 'ja', pending: units.map((_text, i) => i) }, [result(texts, target, 'ja')]);
    expect(output.report).toMatchObject({ rejected: 0 });
    expect(output.writes[0].content).toContain('(`48`)');
  });

  it('uses an ASCII paren where a split unit opens one an English fragment closes', () => {
    const english = '| Element | Notes |\n| --- | --- |\n| `<image />` | A logo or picture.<br />`src` (required), `width` in printer dots (`200`) |\n';
    write(SOURCE, english);
    const units = parseDocsMdxUnits(SOURCE, english).units.map(unit => unit.source);
    expect(units).toContain('in printer dots (');
    for (const sibling of LOCALES) write(sourceToTranslatedPath(SOURCE, sibling), GERMAN);
    const target = sourceToTranslatedPath(SOURCE, 'zh-CN');
    const texts = units.map(text => ({ '| Element | Notes |': '| 元素 | 说明 |', '| A logo or picture.': '| 徽标或图片。',
      '(required),': '(必需),', 'in printer dots (': '以打印机点数为单位（' })[text] ?? text);
    const output = apply({ ...ENTRY, target, locale: 'zh-CN', pending: units.map((_text, i) => i) }, [result(texts, target, 'zh-CN')]);
    expect(output.report).toMatchObject({ rejected: 0 });
    expect(output.writes).toHaveLength(1);
    expect(output.writes[0].content).toContain('(`200`) |');
    expect(output.writes[0].content).not.toContain('（');
  });

  it.each([
    [' in printer dots (', '以打印机点数为单位（', '以打印机点数为单位('],
    [' (same as ', '（等同于', '(等同于'],
    ['(required), ', '（必需），', '（必需），'],
    [') and more', '）以及更多', ')以及更多'],
    [' in dots (', '以点为单位', '以点为单位'],
    ['see (a) and (', '见（a）和（', '见（a）和('],
  ])('asciiUnpairedParens(%j, %j) gives %j', (source, text, expected) => {
    expect(asciiUnpairedParens(source, text)).toBe(expected);
  });

  it('accepts the former product name when the English unit itself carries it', () => {
    write(SOURCE, 'Until November 2025 the plugin was listed as WooCommerce POS.\n');
    for (const sibling of LOCALES) write(sourceToTranslatedPath(SOURCE, sibling), GERMAN);
    const target = sourceToTranslatedPath(SOURCE, 'de');
    const translated = 'Bis November 2025 hieß das Plugin WooCommerce POS.';
    const output = apply({ ...ENTRY, target, locale: 'de', pending: [0] }, [result([translated], target, 'de')]);
    expect(output.report).toMatchObject({ applied: 1, rejected: 0 });
    expect(output.writes).toEqual([{ path: target, content: translated + '\n' }]);
  });

  it.each([
    [4, 'Aktualisieren Sie Ihren Shop.', 'inline_code_changed'],
    [5, 'Besuchen Sie den [Support](https://example.test/wrong).', 'link_url_changed'],
    [3, 'Öffnen Sie die Einstellungen.\nRichten Sie den Shop ein.', 'line_count'],
    [3, '  ', 'empty'],
    [3, 'WooCommerce POS einrichten.', 'WooCommerce POS'],
  ])('rejects invalid unit u%i (%s) and saves other accepted units as partials', (index, text, reason) => {
    const texts = [...TEXTS];
    texts[index] = text;
    writeState(rootDir, { [TARGET]: { source: 'old-blob', partial: { previous: 'Früher' } } });
    const output = apply(ENTRY, [result(texts)]);
    expect(output.writes).toEqual([]);
    expect(output.report).toMatchObject({ applied: 5, rejected: 1, files_incomplete: [TARGET] });
    expect(output.report.rejected_details).toEqual([{ target: TARGET, unit: `u${index}`, reason: expect.stringContaining(reason) }]);
    expect(output.state[TARGET].source).toBe('old-blob');
    expect(output.state[TARGET].partial.previous).toBe('Früher');
    for (let i = 0; i < TEXTS.length; i += 1) {
      expect(output.state[TARGET].partial[mdxHash(i)]).toBe(i === index ? undefined : TEXTS[i]);
    }
    expect(readState(rootDir)[TARGET].partial).toEqual({ previous: 'Früher' });
  });

  it('accepts and reports a warning-only unit', () => {
    siblings();
    const texts = [...TEXTS];
    texts[3] = 'Gehe zu den Einstellungen.';
    const output = apply(ENTRY, [result(texts)]);
    expect(output.writes).toHaveLength(1);
    expect(output.report).toMatchObject({ applied: 6, rejected: 0, warnings: 1,
      warning_details: [{ target: TARGET, unit: 'u3', codes: ['locale_style_violation'] }] });
  });

  it('records an identical short unit in same without duplicating its hash', () => {
    write(SOURCE, '# API\n');
    siblings();
    const hash = mdxHash(0, '# API\n');
    const output = apply({ ...ENTRY, pending: [0] }, [result(['API'])]);
    expect(output.writes).toEqual([{ path: TARGET, content: '# API {#api}\n' }]);
    expect(output.state[TARGET]).toEqual({ source: 'new-blob', same: [hash] });
    expect(output.report).toMatchObject({ applied: 1, warnings: 1,
      warning_details: [{ target: TARGET, unit: 'u0', codes: ['identical'] }] });
    writeState(rootDir, output.state);
    expect(apply({ ...ENTRY, pending: [0] }, [result(['API'])]).state[TARGET].same).toEqual([hash]);
  });

  it('accepts an allowlisted English-identical MDX unit and records its hash in same', () => {
    const name = 'Brazilian Market on WooCommerce / Extra Checkout Fields for Brazil';
    const source = ENGLISH + `\n<Image alt="${name}" />\n`;
    write(SOURCE, source);
    siblings();
    const output = apply({ ...ENTRY, pending: [...ENTRY.pending, 6] }, [result([...TEXTS, name])]);
    expect(output.writes).toEqual([{ path: TARGET, content: GERMAN + `\n<Image alt="${name}" />\n` }]);
    expect(output.report).toMatchObject({ applied: 7, rejected: 0, files_incomplete: [] });
    expect(output.state[TARGET]).toEqual({ source: 'new-blob', same: [mdxHash(6, source)] });
  });

  it.each(['Open the settings page to configure your store.', '| `rest_cannot_view` | WordPress REST API |'])(
    'accepts identical MDX with a warning: %s', text => {
      const source = ENGLISH.replace('Open the settings page to configure your store.', text);
      write(SOURCE, source);
      siblings();
      const texts = TEXTS.map((translated, index) => index === 3 ? text : translated);
      const output = apply(ENTRY, [result(texts)]);
      expect(output.writes).toEqual([{ path: TARGET, content: GERMAN.replace(TEXTS[3], text) }]);
      expect(output.report).toMatchObject({ applied: 6, rejected: 0, warnings: 1,
        warning_details: [{ target: TARGET, unit: 'u3', codes: ['identical'] }] });
      expect(output.state[TARGET].same).toEqual([mdxHash(3, source)]);
    },
  );

  it('still rejects a complete file with at least three leftover prose lines', () => {
    siblings();
    const parsed = parseDocsMdxUnits(SOURCE, ENGLISH);
    const output = apply(ENTRY, [result(parsed.units.map(unit => decodeDocsUnitSource(parsed, unit)))]);
    expect(output.writes).toEqual([]);
    expect(output.report).toMatchObject({ applied: 6, rejected: 1, warnings: 6 });
    expect(output.report.rejected_details).toContainEqual({ target: TARGET, unit: null, reason: expect.stringContaining('leftover_prose') });
    expect(output.state[TARGET].attempts).toEqual(Object.fromEntries(ENTRY.pending.map(index => [mdxHash(index), 1])));
  });

  it.each([undefined, {}, { source: 'old' }, { same: ['hash'] }, { partial: { previous: 'Früher' } }, { attempts: { [mdxHash(0)]: 2 } }])(
    'keeps attempts and prior state %j when no units are accepted', previous => {
      if (previous !== undefined) writeState(rootDir, { [TARGET]: previous });
      const output = apply(ENTRY, [result(TEXTS.map(() => ''))]);
      expect(output.writes).toEqual([]);
      expect(output.report).toMatchObject({ applied: 0, rejected: 6, files_incomplete: [TARGET] });
      const attempts = Object.fromEntries(ENTRY.pending.map(index => [mdxHash(index), (previous?.attempts?.[mdxHash(index)] ?? 0) + 1]));
      expect(output.state[TARGET]).toMatchObject({ ...previous, attempts });
      writeState(rootDir, output.state);
      expect(readState(rootDir)).toEqual({ [TARGET]: { ...previous, attempts } });
    },
  );

  it('counts absent or non-string results as missing and uses all matching locale packets', () => {
    writeState(rootDir, { [TARGET]: { attempts: { [mdxHash(0)]: 1, [mdxHash(1)]: 2, [mdxHash(4)]: 1 } } });
    const output = apply(ENTRY, [result(['Falsch'], TARGET, 'fr'),
      { locale: 'de', files: { [TARGET]: { u1: TEXTS[1], u2: null, u3: 7 } } },
      { locale: 'de', files: { [TARGET]: { u4: TEXTS[4] } } }, { locale: 'de' }, null]);
    expect(output.report).toMatchObject({ applied: 2, missing: 4, rejected: 0, files_incomplete: [TARGET] });
    expect(output.state[TARGET].partial).toEqual({ [mdxHash(1)]: TEXTS[1], [mdxHash(4)]: TEXTS[4] });
    expect(output.state[TARGET].attempts).toEqual({ [mdxHash(0)]: 2, [mdxHash(2)]: 1, [mdxHash(3)]: 1, [mdxHash(5)]: 1 });
  });

  it('clears accepted attempts when the page is written, preserving other hashes', () => {
    siblings();
    writeState(rootDir, { [TARGET]: { attempts: { [mdxHash(0)]: 2, [mdxHash(3)]: 1, old: 3 } } });
    const output = apply();
    expect(output.writes).toEqual([{ path: TARGET, content: GERMAN }]);
    expect(output.state[TARGET]).toEqual({ source: 'new-blob', attempts: { old: 3 } });
  });

  it('record only sets source and preserves same and partial, without reading the source', () => {
    const previous = { source: 'old', same: ['hash'], partial: { hash: 'Text' } };
    writeState(rootDir, { [TARGET]: previous, untouched: { source: 'keep' } });
    const output = apply({ ...ENTRY, status: 'record', source: 'missing.mdx' }, []);
    expect(output.writes).toEqual([]);
    expect(output.state).toEqual({ [TARGET]: { ...previous, source: 'new-blob' }, untouched: { source: 'keep' } });
    expect(output.report.applied).toBe(0);
  });

  it('refreshes source and drops partial without writing unchanged content', () => {
    write(TARGET, GERMAN);
    writeState(rootDir, { [TARGET]: { source: 'old', partial: { old: 'Alt' } } });
    const output = apply({ ...ENTRY, status: 'refresh', pending: [], reused: { ...TEXTS } }, []);
    expect(output.writes).toEqual([]);
    expect(output.state[TARGET]).toEqual({ source: 'new-blob' });
    expect(output.report.files_incomplete).toEqual([]);
    expect(output.report.sources_held_back).toEqual([]);
  });

  it('refreshes a translation after English deletes a section and its anchor', () => {
    write(TARGET, GERMAN + '\n## Was zu tun ist {#what-to-do}\n\nVeraltete Anweisungen.\n');
    writeState(rootDir, { [TARGET]: { source: 'old' } });
    siblings();
    const output = apply({ ...ENTRY, status: 'refresh', pending: [], reused: { ...TEXTS } }, []);
    expect(output.writes).toEqual([{ path: TARGET, content: GERMAN }]);
    expect(output.writes[0].content).not.toContain('{#what-to-do}');
    expect(output.writes[0].content).not.toContain('Veraltete Anweisungen.');
    expect(output.report).toMatchObject({ rejected: 0, files_incomplete: [], sources_held_back: [] });
    expect(output.state[TARGET]).toEqual({ source: 'new-blob' });
  });

  it.each([undefined, { source: 'old', partial: { previous: 'Früher' }, attempts: { [mdxHash(0)]: 2 } }])('clears partials when a complete file fails the CI untranslated-prop gate: %j', previous => {
    const source = ENGLISH + '\n<Image alt="Receipt preview" />\n';
    write(SOURCE, source);
    siblings();
    if (previous) writeState(rootDir, { [TARGET]: previous });
    const output = apply({ ...ENTRY, reused: { 6: 'Receipt preview' } });
    expect(output.writes).toEqual([]);
    expect(output.report.files_incomplete).toEqual([TARGET]);
    expect(output.report).toMatchObject({ applied: 6, missing: 0, rejected: 1 });
    expect(output.report.rejected_details).toContainEqual({ target: TARGET, unit: null, reason: 'untranslated_props (alt="Receipt preview")' });
    expect(output.state[TARGET]?.partial).toBeUndefined();
    expect(output.state[TARGET]?.source).toBe(previous?.source);
    expect(output.state[TARGET].attempts).toEqual(Object.fromEntries(ENTRY.pending.map(index => [mdxHash(index), (previous?.attempts?.[mdxHash(index)] ?? 0) + 1])));
  });

  it.each(['missing', 'stub'])('holds back all writes for a source with a %s locale', mode => {
    const source = ENGLISH + '\n' + 'Additional instructions for configuring your store. '.repeat(20) + '\n';
    write(SOURCE, source);
    siblings(GERMAN.repeat(5));
    const missingTarget = sourceToTranslatedPath(SOURCE, 'ja');
    if (mode === 'missing') fs.unlinkSync(path.join(rootDir, missingTarget));
    else write(missingTarget, '# 短い\n');
    writeState(rootDir, { [TARGET]: { source: 'old', partial: { previous: 'Früher' } } });
    const extra = 'Weitere Anweisungen zum Einrichten Ihres Shops. '.repeat(20);
    const entries = ['de', 'fr'].map(locale => ({ ...ENTRY, locale, target: sourceToTranslatedPath(SOURCE, locale), reused: { 6: extra } }));
    const output = applyResults({ rootDir, plan: { targets: entries }, results: entries.map(entry => result(TEXTS, entry.target, entry.locale)) });
    expect(output.writes).toEqual([]);
    expect(output.report).toMatchObject({ applied: 12, files_written: [],
      sources_held_back: [SOURCE], files_incomplete: entries.map(entry => entry.target) });
    expect(output.state[TARGET].source).toBe('old');
    expect(output.state[TARGET].partial).toMatchObject({ previous: 'Früher', [mdxHash(0)]: TEXTS[0] });
    expect(output.state[entries[1].target].source).toBeUndefined();
  });

  it('considers this run\'s writes when all locales are new', () => {
    const entries = LOCALES.map(locale => ({ ...ENTRY, locale, target: sourceToTranslatedPath(SOURCE, locale) }));
    const output = applyResults({ rootDir, plan: { targets: entries }, results: entries.map(entry => result(TEXTS, entry.target, entry.locale)) });
    expect(output.writes.map(write => write.path)).toEqual(entries.map(entry => entry.target));
    expect(output.report.sources_held_back).toEqual([]);
  });
});

describe('page label consistency', () => {
  const target = sourceToTranslatedPath(SOURCE, 'hi-IN');
  const translatedFirst = 'चालान दोबारा भेजने के लिए **दोबारा भेजें** दबाएँ।';
  const englishLabelFirst = 'चालान दोबारा भेजने के लिए **Send again** दबाएँ।';
  const translatedSecond = 'अगर यह नहीं पहुँचता, तो फिर से **दोबारा भेजें** दबाएँ।';
  const englishLabelSecond = 'अगर यह नहीं पहुँचता, तो फिर से **Send again** दबाएँ।';

  it.each([
    ['hi-IN mixed', translatedFirst, englishLabelSecond, 0, 1],
    ['hi-IN consistent', translatedFirst, translatedSecond, 1, 0],
    ['English everywhere', englishLabelFirst, englishLabelSecond, 1, 0],
  ])('%s', (_name, first, second, applied, rejected) => {
    write(SOURCE, 'Press **Send again** to resend the invoice.\n\nIf it does not arrive, press **Send again** once more.\n');
    siblings();
    write(TARGET, GERMAN);
    const entry = { ...ENTRY, locale: 'hi-IN', target, pending: [1], reused: { 0: first } };
    const { report } = apply(entry, [result(['unused', second], target, 'hi-IN')]);
    expect(report).toMatchObject({ applied, rejected });
    expect(report.rejected_details).toEqual(rejected ? [{ target, unit: 'u1', reason: 'page_label_untranslated (Send again)' }] : []);
  });
});

describe('applyResults render check', () => {
  const ZH_TARGET = sourceToTranslatedPath(SOURCE, 'zh-CN');
  const ZH_ENTRY = { ...ENTRY, target: ZH_TARGET, locale: 'zh-CN', pending: [0] };

  it('repairs a CJK bold closer after full-width punctuation and warns emphasis_repaired', () => {
    write(SOURCE, '**Cash.** Count the drawer at close.\n');
    siblings('**Bargeld.** Zählen Sie die Kasse beim Schließen.\n');
    write(TARGET, '**Bargeld.** Zählen Sie die Kasse beim Schließen.\n');
    const output = apply(ZH_ENTRY, [result(['**现金。**打烊时清点钱箱。'], ZH_TARGET, 'zh-CN')]);
    expect(output.writes).toEqual([{ path: ZH_TARGET, content: '**现金。** 打烊时清点钱箱。\n' }]);
    expect(output.report.rejected_details).toEqual([]);
    expect(output.report.warning_details).toEqual([{ target: ZH_TARGET, unit: 'u0', codes: ['emphasis_repaired'] }]);
  });

  it('rejects a unit whose bold still renders literally', () => {
    write(SOURCE, 'Check when **several orders** differ.\n');
    siblings('Prüfen Sie, wenn **mehrere Bestellungen** abweichen.\n');
    const output = apply({ ...ENTRY, pending: [0] }, [result(['Prüfen Sie, wenn **mehrere Bestellungen ** abweichen.'])]);
    expect(output.writes).toEqual([]);
    expect(output.report.rejected_details).toEqual([{ target: TARGET, unit: 'u0', reason: expect.stringContaining('literal_emphasis') }]);
    expect(output.report.files_incomplete).toEqual([TARGET]);
  });

  it('repairs a unit whose bold covers the wrong words and rejects one a space cannot fix', () => {
    write(SOURCE, 'Scan **"A"** or **"B"** codes.\n');
    siblings('Scannen Sie **"A"** oder **"B"**.\n');
    write(TARGET, 'Scannen Sie **"A"** oder **"B"**.\n');
    const good = apply(ZH_ENTRY, [result(['扫描 **「A」**或**「B」** 条码。'], ZH_TARGET, 'zh-CN')]);
    expect(good.writes).toEqual([{ path: ZH_TARGET, content: '扫描 **「A」** 或 **「B」** 条码。\n' }]);
    expect(good.report.warning_details).toEqual([{ target: ZH_TARGET, unit: 'u0', codes: ['emphasis_repaired'] }]);
    const bad = apply(ZH_ENTRY, [result(['扫描（**A **）或**B**条码。'], ZH_TARGET, 'zh-CN')]);
    expect(bad.writes).toEqual([]);
    expect(bad.report.rejected_details).toEqual([{ target: ZH_TARGET, unit: 'u0', reason: 'misplaced_emphasis' }]);
  });

  it('removes ** from a frontmatter unit and keeps it in a paragraph', () => {
    const german = '---\ndescription: "press Prüfen."\n---\n\nZum Testen **Prüfen** drücken.\n';
    write(SOURCE, '---\ndescription: "press Check."\n---\n\nPress **Check** to test.\n');
    siblings(german);
    const output = apply({ ...ENTRY, pending: [0, 1] }, [result(['press **Prüfen**.', 'Zum Testen **Prüfen** drücken.'])]);
    expect(output.report.rejected_details).toEqual([]);
    expect(output.writes).toEqual([{ path: TARGET, content: german }]);
    expect(output.report.warning_details).toEqual([{ target: TARGET, unit: 'u0', codes: ['emphasis_repaired'] }]);
  });

  it('keeps ** a paragraph adds where the English has none', () => {
    const german = 'Zum Testen **Prüfen** drücken.\n';
    write(SOURCE, 'Press Check to test.\n');
    siblings(german);
    const output = apply({ ...ENTRY, pending: [0] }, [result([german.trim()])]);
    expect(output.report.rejected_details).toEqual([]);
    expect(output.writes).toEqual([{ path: TARGET, content: german }]);
    expect(output.report.warning_details).toEqual([]);
  });

  it('rejects a unit that no longer parses as MDX', () => {
    write(SOURCE, 'Use the <Badge>Pro</Badge> option.\n');
    siblings('Verwenden Sie die Option <Badge>Pro</Badge>.\n');
    const output = apply({ ...ENTRY, pending: [0] }, [result(['Verwenden Sie die Option <Badge>Pro.'])]);
    expect(output.writes).toEqual([]);
    expect(output.report.rejected_details).toEqual([{ target: TARGET, unit: 'u0', reason: expect.stringContaining('mdx_parse') }]);
  });

  it('rejects a kbd unit whose translation drops a tag', () => {
    write(SOURCE, 'Open <kbd>Settings</kbd> → <kbd>Barcode Scanning</kbd> to test the scanner.\n');
    siblings('Öffnen Sie <kbd>Einstellungen</kbd> → <kbd>Barcode-Scannen</kbd>, um den Scanner zu testen.\n');
    const output = apply({ ...ENTRY, pending: [0] }, [result(['Öffnen Sie <kbd>Einstellungen</kbd> → Barcode-Scannen, um den Scanner zu testen.'])]);
    expect(output.writes).toEqual([]);
    expect(output.report.rejected_details).toEqual([{ target: TARGET, unit: 'u0', reason: 'inline_tag_changed' }]);
  });
});

describe('applyResults JSON', () => {
  const source = 'i18n/en/strings.json';
  const target = 'i18n/de/strings.json';
  const english = { label: { message: 'Hello {name}, {name}: {count}', description: 'Greeting' }, short: 'API', next: 'Next page', ignored: { description: 'Keep' } };
  const entry = { ...ENTRY, target, source, kind: 'json', pending: [0, 1, 2] };
  const hash = key => unitHash(['json', key, '', typeof english[key] === 'string' ? english[key] : english[key].message].join('\0'));

  it.each([['3, 2, 2', true], ['30, 2', true], ['30, 2, 1', true], ['2, 30, 2', false], ['2, 30, 2, 1', false], ['30, 2, 2, 2', false]])('requires the source digit-run multiset in JSON: %s', (numbers, rejected) => {
    write(source, { label: 'Wait 30 seconds, then 2 seconds, then 2 seconds.' });
    const output = apply({ ...entry, pending: [0] }, [result([`Warten Sie jeweils ${numbers} Sekunden.`], target)]);
    expect(output.report.rejected_details).toEqual(rejected ? [{ target, unit: 'u0', reason: 'numbers' }] : []);
    expect(output.writes).toHaveLength(rejected ? 0 : 1);
  });

  it.each(['Brazilian Market on WooCommerce / Extra Checkout Fields for Brazil',
    'WCPOS Pro', '{authorName} - {nPosts}', 'Version: {versionLabel}', english.label.message])('accepts identical JSON with a warning: %s', name => {
    write(source, { name });
    const output = apply({ ...entry, pending: [0] }, [result([name], target)]);
    expect(JSON.parse(output.writes[0].content)).toEqual({ name });
    expect(output.report).toMatchObject({ applied: 1, rejected: 0, warnings: 1,
      warning_details: [{ target, unit: 'u0', codes: ['identical'] }] });
    expect(output.state[target].same).toEqual([unitHash(['json', 'name', '', name].join('\0'))]);
  });

  it('accepts an Arabic JSON plural without the English digit', () => {
    write(source, { label: '1 item|{count} items' });
    const target = 'i18n/ar/strings.json';
    const text = 'عنصر واحد|{count} عنصر';
    const output = apply({ ...entry, target, locale: 'ar', pending: [0] }, [result([text], target, 'ar')]);
    expect(output.report).toMatchObject({ applied: 1, rejected: 0 });
    expect(JSON.parse(output.writes[0].content)).toEqual({ label: text });
  });

  it('rebuilds messages, keeps descriptions, and accepts reordered placeholder multisets', () => {
    write(source, english);
    const output = apply(entry, [result(['{count}: Hallo {name}, {name}', 'API', 'Nächste Seite'], target)]);
    expect(JSON.parse(output.writes[0].content)).toEqual({ ...english,
      label: { ...english.label, message: '{count}: Hallo {name}, {name}' }, next: 'Nächste Seite' });
    expect(output.state[target]).toEqual({ source: 'new-blob', same: [hash('short')] });
  });

  it.each([
    ['Hallo {name}: {count}', 'placeholders'], ['Hallo {other}, {name}: {count}', 'placeholders'],
    [' ', 'empty'], ['WooCommerce POS {name}, {name}: {count}', 'WooCommerce POS'],
  ])('rejects invalid JSON translations (%s) and stores accepted partials', (text, reason) => {
    write(source, english);
    const output = apply(entry, [result([text, 'API', 'Nächste Seite'], target)]);
    expect(output.writes).toEqual([]);
    expect(output.report.rejected_details).toEqual([{ target, unit: 'u0', reason: expect.stringContaining(reason) }]);
    expect(output.state[target]).toEqual({ same: [hash('short')], partial: { [hash('short')]: 'API', [hash('next')]: 'Nächste Seite' }, attempts: { [hash('label')]: 1 } });
  });

  it('counts missing JSON units and clears accepted attempts across runs', () => {
    write(source, english);
    writeState(rootDir, { [target]: { attempts: { [hash('label')]: 1, [hash('short')]: 2 } } });
    const first = apply(entry, [result([undefined, 'API', 'Nächste Seite'], target)]);
    expect(first.state[target].attempts).toEqual({ [hash('label')]: 2 });
    writeState(rootDir, first.state);
    const second = apply({ ...entry, pending: [0], reused: { 1: 'API', 2: 'Nächste Seite' } }, [result(['Hallo {name}, {name}: {count}'], target)]);
    expect(second.writes).toHaveLength(1);
    expect(second.state[target].attempts).toBeUndefined();
  });
});

describe('per-row attempts for repeated units', () => {
  const HEADER = '| Field | Type | Description |';
  const TABLES = ['# Fields', `${HEADER}\n| --- | --- | --- |\n| \`id\` | integer | The order ID. |`,
    '## Totals', `${HEADER}\n| --- | --- | --- |\n| \`total\` | string | The order total. |`,
    '## Lines', `${HEADER}\n| --- | --- | --- |\n| \`qty\` | integer | The line quantity. |`].join('\n\n') + '\n';
  const TABLE_TEXTS = ['Felder', '| Feld | Typ | Beschreibung |', '| `id` | Ganzzahl | Die Bestell-ID. |',
    'Summen', '| Feld | Typ | Beschreibung |', '| `total` | Zeichenkette | Die Bestellsumme. |',
    'Positionen', '| Feld | Typ | Beschreibung |', '| `qty` | Ganzzahl | Die Positionsmenge. |'];
  const ALL = { ...ENTRY, pending: [0, 1, 2, 3, 4, 5, 6, 7, 8] };
  let H;
  beforeEach(() => {
    write(SOURCE, TABLES);
    H = mdxHash(1, TABLES);
  });

  it('counts one attempt per repeated row when results are missing', () => {
    expect([4, 7].map(index => mdxHash(index, TABLES))).toEqual([H, H]);
    const first = apply(ALL, []);
    const attempts = first.state[TARGET].attempts;
    expect(Object.keys(attempts)).toHaveLength(9);
    expect(Object.values(attempts).every(count => count === 1)).toBe(true);
    expect(attempts).toMatchObject({ [H]: 1, [`${H}#1`]: 1, [`${H}#2`]: 1 });
    writeState(rootDir, first.state);
    const second = apply(ALL, []);
    expect(Object.values(second.state[TARGET].attempts)).toEqual(Array(9).fill(2));
    expect(Object.values(second.state[TARGET].attempts).every(count => count < QUARANTINE_AFTER)).toBe(true);
  });

  it('keeps the attempt only for the rejected repeated row', () => {
    const texts = [...TABLE_TEXTS];
    texts[4] = '| Feld | Typ |';
    const output = apply(ALL, [result(texts)]);
    expect(output.report.rejected_details).toEqual([{ target: TARGET, unit: 'u4', reason: 'table_shape' }]);
    expect(output.state[TARGET].attempts).toEqual({ [`${H}#1`]: 1 });
    expect(output.state[TARGET].partial[H]).toBe(TABLE_TEXTS[1]);
  });

  it('moves only the pending repeated row attempt', () => {
    writeState(rootDir, { [TARGET]: { attempts: { [H]: 2, [`${H}#2`]: 2 } } });
    const output = apply({ ...ALL, pending: [4] }, []);
    expect(output.state[TARGET].attempts).toEqual({ [H]: 2, [`${H}#1`]: 1, [`${H}#2`]: 2 });
  });

  it('clears the attempt of a repeated row reused from partial', () => {
    writeState(rootDir, { [TARGET]: { attempts: { [`${H}#1`]: 1 } } });
    const output = apply({ ...ALL, pending: [0, 1, 2, 3, 5, 6, 7, 8], reused: { 4: TABLE_TEXTS[4] } }, [result(TABLE_TEXTS)]);
    expect(output.report).toMatchObject({ applied: 8, rejected: 0, missing: 0 });
    expect(output.state[TARGET].attempts).toBeUndefined();
  });

  it('keeps the reused row attempt when the file is rejected', () => {
    write(SOURCE, TABLES + '\n<Image alt="Receipt preview" />\n');
    writeState(rootDir, { [TARGET]: { attempts: { [`${H}#1`]: 1 } } });
    const output = apply({ ...ALL, pending: [0, 1, 2, 3, 5, 6, 7, 8], reused: { 4: TABLE_TEXTS[4], 9: 'Receipt preview' } }, [result(TABLE_TEXTS)]);
    expect(output.writes).toEqual([]);
    expect(output.report.rejected_details).toContainEqual({ target: TARGET, unit: null, reason: expect.stringContaining('untranslated_props') });
    expect(output.state[TARGET].attempts).toMatchObject({ [`${H}#1`]: 1 });
  });
});

describe('failedAttemptsState', () => {
  it.each([false, true])('increments every pending attempt without changing other state or disk (existing: %s)', existing => {
    siblings();
    write(TARGET, GERMAN);
    const other = sourceToTranslatedPath(SOURCE, 'fr');
    const saved = { source: 'old-blob', same: [mdxHash(2)], partial: { previous: 'Früher' }, attempts: { [mdxHash(0)]: 2, previous: 4 } };
    const state = { [other]: { source: 'other-blob', same: ['same'], partial: { kept: 'texte' }, attempts: { kept: 3 } }, ...(existing ? { [TARGET]: saved } : {}) };
    writeState(rootDir, state);
    const before = read(STATE_PATH);
    const plan = { targets: [ENTRY, { ...ENTRY, target: other, locale: 'fr', status: 'record', pending: [] }] };
    expect(apply(ENTRY, [result()]).report.applied).toBe(ENTRY.pending.length);
    const output = failedAttemptsState({ rootDir, plan });
    expect(output).toEqual({ ...state, [TARGET]: { ...(existing ? saved : {}), attempts: {
      ...(existing ? saved.attempts : {}),
      ...Object.fromEntries(ENTRY.pending.map(index => [mdxHash(index), (existing ? saved.attempts[mdxHash(index)] ?? 0 : 0) + 1])),
    } } });
    expect(read(STATE_PATH)).toBe(before);
    expect(read(TARGET)).toBe(GERMAN);
  });
});

describe('quoted app messages', () => {
  const MESSAGE = 'Your store changed this order';
  const QUOTING = `The screen says **${MESSAGE}.**`;
  const REWORDED = 'Auf dem Bildschirm steht **Ihr Shop hat die Bestellung angepasst.**';
  const app_messages = { [MESSAGE]: ['Diese Bestellung wurde im Shop geändert', 'Ihr Shop hat diese Bestellung geändert.'] };
  const applyUnits = (units, entry = {}) => {
    write(SOURCE, units.map(([english]) => english).join('\n\n') + '\n');
    siblings();
    return apply({ ...ENTRY, pending: units.map((_, index) => index), app_messages, ...entry }, [result(units.map(([, german]) => german))]).report;
  };

  it.each([
    'Auf dem Bildschirm steht **Ihr Shop hat diese Bestellung geändert.**',
    'Auf dem Bildschirm steht **Diese Bestellung wurde im Shop geändert**.',
    'Auf dem Bildschirm steht **„ihr Shop hat diese Bestellung geändert“**.',
  ])('accepts the app text: %s', german => {
    expect(applyUnits([[QUOTING, german]])).toMatchObject({ applied: 1, rejected: 0 });
  });

  it('rejects a reworded message, but not one in plain prose or one the plan does not name', () => {
    const rejected = [{ target: TARGET, unit: 'u0', reason: `app_message_reworded (${MESSAGE})` }];
    const prose = [`Check whether ${MESSAGE.toLowerCase()}.`, 'Prüfen Sie, ob der Shop die Bestellung angepasst hat.'];
    expect(applyUnits([[QUOTING, REWORDED], prose])).toMatchObject({ applied: 1, rejected_details: rejected });
    expect(applyUnits([[QUOTING, REWORDED]], { app_messages: undefined })).toMatchObject({ applied: 1, rejected: 0 });
  });

  it('does not check a reused unit', () => {
    const exact = 'Dort steht **Ihr Shop hat diese Bestellung geändert.**';
    expect(applyUnits([[QUOTING, REWORDED], [`It says **${MESSAGE}.**`, exact]], { pending: [1], reused: { 0: REWORDED } }))
      .toMatchObject({ applied: 1, rejected: 0, files_written: [TARGET] });
  });

  describe('product names', () => {
    const UPDATE = 'Update the WooCommerce POS plugin on this site to continue';
    const [SAME, OTHER] = ['Aktualisieren Sie das WCPOS-Plugin auf dieser Website', 'Bringen Sie das WCPOS-Plugin auf den neuesten Stand'];
    const names = { app_messages: { [UPDATE]: [SAME] } };
    it.each([
      ['only in the quoted message', `A store reads "${UPDATE}"`, `Ein Shop zeigt „${SAME}“`, names, null],
      ['in a quote that differs in case and full stop', `A store reads **${UPDATE.replace('Update', 'update')}.**`, `Ein Shop zeigt **${SAME}**`, names, null],
      ['also outside the quote', `WooCommerce reads "${UPDATE}"`, `Der Shop zeigt „${SAME}“`, names, 'protected_term_removed'],
      ['in a reworded message', `A store reads "${UPDATE}"`, `Ein Shop zeigt „${OTHER}“`, names, `protected_term_removed, app_message_reworded (${UPDATE})`],
      ['in a unit without app messages', `A store reads "${UPDATE}"`, `Ein Shop zeigt „${SAME}“`, { app_messages: undefined }, 'protected_term_removed'],
    ])('a name missing from the translation, in English %s', (_name, english, german, entry, reason) => {
      expect(applyUnits([[english, german]], entry)).toMatchObject(reason
        ? { applied: 0, files_written: [], rejected_details: [{ target: TARGET, unit: 'u0', reason }] }
        : { applied: 1, files_written: [TARGET], rejected_details: [] });
    });
  });

  const EXACT = 'Dort steht **Ihr Shop hat diese Bestellung geändert.**';
  const IMAGE = ['<Image alt="Receipt preview" />', 'Receipt preview'];
  it.each([
    ['rejected for another reason', 1, EXACT, [], { applied: 0, rejected_details: [{ target: TARGET, unit: 'u0', reason: 'numbers' }] }, true],
    ['missing from the results', 1, undefined, [], { missing: 1, rejected: 0 }, true],
    ['accepted in a rejected file', 1, `${EXACT} 3`, [IMAGE],
      { applied: 2, rejected_details: [{ target: TARGET, unit: null, reason: expect.stringContaining('untranslated_props') }] }, true],
    ['accepted', 1, `${EXACT} 3`, [], { applied: 1, rejected: 0 }, false],
    ['rejected with an attempt left', 2, REWORDED, [], { applied: 0, rejected: 1 }, false],
  ])('a unit %s is named only if it parks in this run', (_name, left, german, others, report, named) => {
    const english = `${QUOTING} 3`;
    writeState(rootDir, { [TARGET]: { attempts: { [mdxHash(0, `${english}\n`)]: QUARANTINE_AFTER - left } } });
    expect(applyUnits([[english, german], ...others])).toMatchObject({ ...report,
      app_messages_parked: named ? [{ target: TARGET, unit: 'u0', messages: [MESSAGE] }] : [] });
  });

  it('names every parked unit that quotes a message in stdout, the report and report.md', () => {
    const other = sourceToTranslatedPath(SOURCE, 'ar');
    const parked = (target, unit, messages) => ({ target, unit, source: QUOTING, attempts: 3, ...(messages && { app_messages: messages }) });
    write(SOURCE, `${QUOTING}\n\nIt says **${MESSAGE}.**\n`);
    writeState(rootDir, { [TARGET]: { attempts: { [mdxHash(0, read(SOURCE))]: QUARANTINE_AFTER - 1 } } });
    write('plan.json', { targets: [{ ...ENTRY, pending: [0, 1], app_messages }], quarantined: [
      parked(TARGET, 'u10', [MESSAGE]), parked(TARGET, 'u9', [MESSAGE]), parked(TARGET, 'u8'), parked(other, 'u4', [MESSAGE]),
    ] });
    write('results/de.json', result([REWORDED, REWORDED]));
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    runCli(['--root', rootDir, '--plan', path.join(rootDir, 'plan.json'), '--results', path.join(rootDir, 'results'),
      '--report', path.join(rootDir, 'report.json'), '--report-md', path.join(rootDir, 'report.md')]);
    const expected = [[other, 'u4'], [TARGET, 'u0'], [TARGET, 'u9'], [TARGET, 'u10']];
    expect(JSON.parse(read('report.json'))).toMatchObject({ rejected: 2,
      app_messages_parked: expected.map(([target, unit]) => ({ target, unit, messages: [MESSAGE] })) });
    expect(JSON.parse(stdout.mock.calls[0][0]).app_messages_parked).toEqual({ count: 4, files: [other, TARGET] });
    expect(read('report.md')).toContain(['## Parked units that quote an app message', '', '| Target | Unit | Message |', '| --- | --- | --- |',
      ...expected.map(([target, unit]) => `| ${target} | ${unit} | ${MESSAGE} |`), '', '## Held'].join('\n'));
  });
});

describe('apply CLI', () => {
  it('writes only the serialized failed-state without results or reports and prints nothing', () => {
    write(TARGET, GERMAN);
    writeState(rootDir, { [TARGET]: { source: 'old-blob', partial: { previous: 'Früher' }, attempts: { [mdxHash(0)]: 1 } } });
    const before = read(STATE_PATH);
    const plan = { targets: [ENTRY] };
    write('input/plan.json', plan);
    const output = spawnSync(process.execPath, [path.resolve(__dirname, '../docs-translation/apply.js'),
      '--root', rootDir, '--plan', path.join(rootDir, 'input/plan.json'), '--failed-state', path.join(rootDir, 'output/failed.json')], { encoding: 'utf8' });
    expect(output.status).toBe(0);
    expect(output.stdout).toBe('');
    expect(output.stderr).toBe('');
    expect(read('output/failed.json')).toBe(serializeState(failedAttemptsState({ rootDir, plan })));
    expect(read(STATE_PATH)).toBe(before);
    expect(read(TARGET)).toBe(GERMAN);
    expect(fs.readdirSync(rootDir).sort()).toEqual(['i18n', 'input', 'output', 'versioned_docs']);
    expect(fs.readdirSync(path.join(rootDir, 'output'))).toEqual(['failed.json']);
  });

  it('writes translations, state, JSON and Markdown reports and prints one summary line', () => {
    siblings();
    write('input/plan.json', { targets: [ENTRY] });
    write('results/de.json', result());
    write('results/invalid.json', '{invalid');
    write('results/ignore.txt', 'not JSON');
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    runCli(['--root', rootDir, '--plan', path.join(rootDir, 'input/plan.json'),
      '--results', path.join(rootDir, 'results'), '--report', path.join(rootDir, 'reports/result.json'),
      '--report-md', path.join(rootDir, 'reports/result.md')]);
    expect(read(TARGET)).toBe(GERMAN);
    expect(readState(rootDir)[TARGET]).toEqual({ source: 'new-blob' });
    expect(JSON.parse(read('reports/result.json')).files_written).toEqual([TARGET]);
    expect(read('reports/result.md')).toContain('| de | 1 |');
    expect(stdout).toHaveBeenCalledTimes(1);
    expect(JSON.parse(stdout.mock.calls[0][0])).toEqual({ applied: 6, rejected: 0, warnings: 0, missing: 0, files: 1, incomplete: 0,
      app_messages_parked: { count: 0, files: [] } });
  });

  it('treats missing result files as missing units', () => {
    write('plan.json', { targets: [ENTRY] });
    fs.mkdirSync(path.join(rootDir, 'results'));
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    runCli(['--root', rootDir, '--plan', path.join(rootDir, 'plan.json'), '--results', path.join(rootDir, 'results'),
      '--report', path.join(rootDir, 'report.json'), '--report-md', path.join(rootDir, 'report.md')]);
    expect(JSON.parse(read('report.json'))).toMatchObject({ applied: 0, missing: 6, files_written: [], files_incomplete: [TARGET] });
    expect(readState(rootDir)).toEqual({ [TARGET]: { attempts: Object.fromEntries(ENTRY.pending.map(index => [mdxHash(index), 1])) } });
  });

  it('lists up to 50 quarantined units with truncated English and the full count', () => {
    const quarantined = Array.from({ length: 51 }, (_, index) => ({ target: TARGET, unit: `u${index}`, attempts: 3, source: 'x'.repeat(125) }));
    write('plan.json', { targets: [], quarantined });
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    runCli(['--root', rootDir, '--plan', path.join(rootDir, 'plan.json'), '--results', path.join(rootDir, 'results'),
      '--report', path.join(rootDir, 'report.json'), '--report-md', path.join(rootDir, 'report.md')]);
    const markdown = read('report.md');
    expect(markdown).toContain('quarantined: 51');
    expect(markdown).toContain('## Quarantined units');
    expect(markdown).toContain(`| ${TARGET} | u49 | 3 | ${'x'.repeat(120)} |`);
    expect(markdown).not.toContain('u50');
    expect(markdown).not.toContain('x'.repeat(121));
  });

  it.each([
    [[], '--plan is required'], [['--plan', 'plan.json'], '--results is required'],
    [['--plan', 'p', '--results', 'r'], '--report is required'],
    [['--plan', 'p', '--results', 'r', '--report', 'j'], '--report-md is required'],
    [['--plan'], 'Missing value for --plan'], [['--unknown'], 'Unknown argument: --unknown'],
  ])('rejects bad arguments %j', (args, message) => {
    expect(() => runCli(args)).toThrow(message);
  });

  it('prints argument errors to stderr and exits 2', () => {
    const output = spawnSync(process.execPath, [path.resolve(__dirname, '../docs-translation/apply.js'), '--unknown'], { encoding: 'utf8' });
    expect(output.status).toBe(2);
    expect(output.stderr).toContain('Unknown argument: --unknown');
    expect(output.stdout).toBe('');
  });
});
