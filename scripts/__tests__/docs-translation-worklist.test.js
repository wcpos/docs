const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { buildWorklist, runCli, PACKET_MAX_CHARS, PACKET_MAX_FILES, QUARANTINE_AFTER } = require('../docs-translation/worklist');
const { applyResults } = require('../docs-translation/apply');
const { recoverTranslations } = require('../docs-translation/recover');
const { parseJsonUnits, applyJsonTranslations } = require('../docs-translation/json-units');
const { STATE_PATH, readState, serializeState, writeState, unitHash, attemptKeys } = require('../docs-translation/state');
const { LOCALES, sourceToTranslatedPath, jsonSourceToTranslatedPath } = require('../check-translation-completeness');

const DOC = 'versioned_docs/version-1.x/guide.mdx';
const TARGET = sourceToTranslatedPath(DOC, 'de');
const JSON_SOURCE = 'i18n/en/theme/strings.json';
const JSON_TARGET = jsonSourceToTranslatedPath(JSON_SOURCE, 'de');
const PARAGRAPH = 'Open the settings page to configure your store.';
const EDITED = 'Open the settings page to configure your receipts.';
const ENGLISH = `---\ntitle: "Store guide"\ndescription: "Read the store guide"\n---\n\n# Manage your store\n\n${PARAGRAPH}\n\nPrint a receipt for your customers.\n\n<Image alt="Receipt preview" />\n`;
const GERMAN = '---\ntitle: "Shop-Anleitung"\ndescription: "Lesen Sie die Shop-Anleitung"\n---\n\n# Verwalten Sie Ihren Shop\n\nÖffnen Sie die Einstellungen, um Ihren Shop einzurichten.\n\nDrucken Sie einen Beleg für Ihre Kunden.\n\n<Image alt="Belegvorschau" />\n';
const REUSED = {
  0: 'Shop-Anleitung', 1: 'Lesen Sie die Shop-Anleitung', 2: 'Verwalten Sie Ihren Shop',
  3: 'Öffnen Sie die Einstellungen, um Ihren Shop einzurichten.',
  4: 'Drucken Sie einen Beleg für Ihre Kunden.', 5: 'Belegvorschau',
};
let rootDir;

function git(...args) {
  return execFileSync('git', ['-C', rootDir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function write(file, content) {
  fs.mkdirSync(path.dirname(path.join(rootDir, file)), { recursive: true });
  fs.writeFileSync(path.join(rootDir, file), typeof content === 'string' ? content : JSON.stringify(content));
}
function commitFixtures() {
  git('add', '.');
  git('commit', '-qm', 'Fixtures');
}
function addDoc(file = DOC, english = ENGLISH, translation = GERMAN, locales = ['de']) {
  write(file, english);
  if (translation !== null) {
    for (const locale of locales) write(sourceToTranslatedPath(file, locale), translation);
  }
}
function schedule(options = {}) {
  return buildWorklist({ rootDir, locales: ['de'], ...options });
}
function jsonHash(key, source) {
  return unitHash(['json', key, '', source].join('\0'));
}

beforeEach(() => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-worklist-'));
  git('init', '-q');
  git('config', 'user.name', 'Worklist Test');
  git('config', 'user.email', 'worklist@example.test');
  write('scripts/docs-translation/glossary.json', { _comment: 'Fixture', de: { Receipt: 'Beleg' } });
  write('scripts/docs-translation/locale-context/de.md', 'German translation notes.\n');
  vi.stubEnv('AUDIT_EXCLUDE', undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(rootDir, { recursive: true, force: true });
});

describe('translation state and JSON units', () => {
  it('reads missing state, serializes canonically, and writes without mutating input', () => {
    expect(STATE_PATH).toBe('i18n/translation-state.json');
    expect(readState(rootDir)).toEqual({});
    const state = { z: { partial: { z: 'Z', a: 'A' }, same: ['z', 'a'], source: 'sha', attempts: { z: 3, a: 1 } }, a: { same: [], partial: {}, attempts: {} } };
    const expected = '{\n  "_comment": "Written by scripts/docs-translation; do not edit by hand.",\n  "a": {},\n  "z": {"source":"sha","same":["a","z"],"partial":{"a":"A","z":"Z"},"attempts":{"a":1,"z":3}}\n}\n';
    expect(serializeState({ _comment: 'Old comment', ...state })).toBe(expected);
    writeState(rootDir, state);
    expect(fs.readFileSync(path.join(rootDir, STATE_PATH), 'utf8')).toBe(expected);
    expect(readState(rootDir)).toEqual({ a: {}, z: { source: 'sha', same: ['a', 'z'], partial: { a: 'A', z: 'Z' }, attempts: { a: 1, z: 3 } } });
    expect(state.z.same).toEqual(['z', 'a']);
    expect(unitHash('abc')).toBe('ba7816bf8f01cfea');
  });

  it('indexes only non-empty messages and preserves descriptions and other values on apply', () => {
    const original = { empty: '', ignored: { description: 'Only context' }, null: null, count: 7,
      save: { message: 'Save', description: 'Button', extra: true }, open: 'Open', blank: { message: '' } };
    const text = JSON.stringify(original);
    expect(parseJsonUnits(text)).toEqual([
      { index: 0, key: 'save', source: 'Save', description: 'Button', valueType: 'message' },
      { index: 1, key: 'open', source: 'Open', valueType: 'string' },
    ]);
    expect(applyJsonTranslations(text, new Map([[0, 'Speichern'], [1, 'Öffnen']]))).toBe(JSON.stringify({
      ...original, save: { ...original.save, message: 'Speichern' }, open: 'Öffnen',
    }, null, 2) + '\n');
    expect(applyJsonTranslations(text, new Map([[1, 'Öffnen']]))).toBe(JSON.stringify({ ...original, open: 'Öffnen' }, null, 2) + '\n');
    expect(JSON.parse(text)).toEqual(original);
  });
});

describe('MDX worklist', () => {
  it('returns zero work and no plan for aligned translations with matching state', () => {
    addDoc();
    commitFixtures();
    writeState(rootDir, { [TARGET]: { source: git('hash-object', DOC) } });
    const before = git('status', '--porcelain');
    expect(schedule()).toEqual({ packets: [], plan: { targets: [], quarantined: [], held_unaligned: [] }, summary: {
      total: 0, packets: 0, targets: { translate: 0, refresh: 0, record: 0, unchanged: 1, deferred: 0 },
      deferred_units: 0, locales: {}, quarantined: 0, held_unaligned: 0,
    } });
    expect(git('status', '--porcelain')).toBe(before);
  });

  it('records a matching git baseline without a state entry', () => {
    addDoc();
    commitFixtures();
    const { plan, summary, packets } = schedule();
    expect(summary.total).toBe(0);
    expect(summary.targets.record).toBe(1);
    expect(packets).toEqual([]);
    expect(plan.targets).toEqual([{ target: TARGET, source: DOC, locale: 'de', kind: 'mdx', status: 'record',
      source_blob: git('hash-object', DOC), pending: [], reasons: { missing: 0, changed: 0, unaligned: 0, english: 0, unpaired: 0, render: 0 } }]);
  });

  it('schedules only the edited paragraph using positions across mixed MDX unit types', () => {
    addDoc();
    commitFixtures();
    write(DOC, ENGLISH.replace(PARAGRAPH, EDITED));
    const { plan, packets, summary } = schedule();
    const { 3: edited, ...others } = REUSED;
    expect(plan.targets[0]).toMatchObject({ pending: [3], reused: others, reasons: { missing: 0, changed: 1, english: 0 } });
    expect(packets[0].files[TARGET].units).toEqual({ u3: { type: 'paragraph', source: EDITED } });
    expect(summary.total).toBe(1);
  });

  it('schedules every missing-target unit with unique IDs and packet metadata', () => {
    addDoc(DOC, ENGLISH, null);
    commitFixtures();
    const { plan, packets, summary } = schedule();
    expect(plan.targets[0]).toMatchObject({ pending: [0, 1, 2, 3, 4, 5], reused: {}, reasons: { missing: 6, changed: 0, english: 0 } });
    const units = { u0: { type: 'frontmatter', source: 'Store guide', key: 'title' },
      u1: { type: 'frontmatter', source: 'Read the store guide', key: 'description' },
      u2: { type: 'heading', source: 'Manage your store' }, u3: { type: 'paragraph', source: PARAGRAPH },
      u4: { type: 'paragraph', source: 'Print a receipt for your customers.' },
      u5: { type: 'jsx_attr', source: 'Receipt preview', attr: 'alt' } };
    expect(packets).toEqual([{ locale: 'de', locale_name: 'German', locale_notes: 'scripts/docs-translation/locale-context/de.md',
      glossary: { Receipt: 'Beleg' }, counts: { units: 6, files: 1, chars: Object.values(units).reduce((sum, u) => sum + u.source.length, 0) },
      files: { [TARGET]: { source_path: DOC, existing_translation: null, kind: 'mdx', units } } }]);
    expect(summary.locales).toEqual({ de: { units: 6, files: 1 } });
  });

  it('prefers the state blob over a commit that changed English and translation together', () => {
    addDoc();
    commitFixtures();
    const oldBlob = git('hash-object', DOC);
    write(DOC, ENGLISH.replace(PARAGRAPH, EDITED));
    write(TARGET, GERMAN + '\n');
    commitFixtures();
    writeState(rootDir, { [TARGET]: { source: oldBlob } });
    expect(schedule().plan.targets[0]).toMatchObject({ status: 'translate', pending: [3], reasons: { changed: 1 } });
    writeState(rootDir, { [TARGET]: { source: '0'.repeat(40) } });
    expect(schedule().plan.targets[0].status).toBe('record');
  });

  it('flags significant English and accepts hashes explicitly marked same', () => {
    addDoc(DOC, PARAGRAPH + '\n', PARAGRAPH + '\n');
    commitFixtures();
    expect(schedule().plan.targets[0]).toMatchObject({ pending: [0], reasons: { english: 1 } });
    writeState(rootDir, { [TARGET]: { source: git('hash-object', DOC), same: [unitHash(['paragraph', '', '', PARAGRAPH].join('\0'))] } });
    expect(schedule().summary).toMatchObject({ total: 0, targets: { unchanged: 1 } });
  });

  it('schedules a reused unit whose bold renders literally with reason render', () => {
    addDoc(DOC, '**Label.** Text\n\nPrint a receipt for your customers.\n', '**标签。**正文\n\n为您的顾客打印收据。\n');
    commitFixtures();
    const [entry] = schedule().plan.targets;
    expect(entry).toMatchObject({ status: 'translate', pending: [0] });
    expect(entry.reused).toEqual({ 1: '为您的顾客打印收据。' });
    expect(entry.reasons).toEqual({ missing: 0, changed: 0, unaligned: 0, english: 0, unpaired: 0, render: 1 });
  });

  it.each([
    ['bold covers the wrong words', 'Scan **"A"** or **"B"** codes.', '扫描 **「A」**或**「B」** 条码。'],
    ['italics show a literal *', '*Checking…* is shown.', '*正在检查…*会显示。'],
    ['italics show a literal _', 'The _PHP side_ is here.', '_PHP 端_在这里。'],
  ])('schedules a reused unit whose %s with reason render', (_name, english, translation) => {
    addDoc(DOC, `${english}\n\nPrint a receipt for your customers.\n`, `${translation}\n\n为您的顾客打印收据。\n`);
    commitFixtures();
    expect(schedule().plan.targets[0]).toMatchObject({ status: 'translate', pending: [0], reasons: { render: 1 } });
  });

  it('reuses short prose and allowlisted terms even when identical to English', () => {
    const text = 'Yes\n\nStripe Terminal\n';
    addDoc(DOC, text, text);
    commitFixtures();
    expect(schedule().summary).toMatchObject({ total: 0, targets: { record: 1 } });
  });

  it('uses an accepted partial for a changed paragraph and refreshes without a model', () => {
    addDoc();
    commitFixtures();
    write(DOC, ENGLISH.replace(PARAGRAPH, EDITED));
    const partial = { [unitHash(['paragraph', '', '', EDITED].join('\0'))]: 'Öffnen Sie die Einstellungen für Ihre Belege.' };
    writeState(rootDir, { [TARGET]: { partial } });
    const { plan, summary } = schedule();
    expect(summary.total).toBe(0);
    expect(plan.targets[0]).toMatchObject({ status: 'refresh', pending: [], reused: { ...REUSED, 3: Object.values(partial)[0] } });
  });

  it('requires changed units without a baseline but still accepts partials', () => {
    addDoc(DOC, ENGLISH, null);
    commitFixtures();
    write(TARGET, GERMAN);
    expect(schedule().plan.targets[0]).toMatchObject({ pending: [0, 1, 2, 3, 4, 5], reasons: { changed: 6 } });
    writeState(rootDir, { [TARGET]: { partial: { [unitHash(['paragraph', '', '', PARAGRAPH].join('\0'))]: REUSED[3] } } });
    expect(schedule().plan.targets[0]).toMatchObject({ pending: [0, 1, 2, 4, 5], reused: { 3: REUSED[3] } });
  });

  it('refreshes for code-only changes while reusing every prose unit', () => {
    const code = '\n```js\nconst enabled = false;\n```\n';
    addDoc(DOC, ENGLISH + code, GERMAN + code);
    commitFixtures();
    write(DOC, ENGLISH + code.replace('false', 'true'));
    const result = schedule();
    expect(result.packets).toEqual([]);
    expect(result.plan.targets[0]).toMatchObject({ status: 'refresh', pending: [], reused: REUSED });
    expect(result.summary).toMatchObject({ total: 0, targets: { refresh: 1 } });
  });

  it('retranslates unpaired text after missing pages and keeps the file when results are absent', () => {
    const english = '# Guide\n\nRead [help](/help).\n';
    const target = '# Anleitung\n\nLesen Sie die [Hilfe](/help).\n\nZusätzlicher Text.\n';
    const missing = 'versioned_docs/version-1.x/z-missing.mdx';
    addDoc(DOC, english, target);
    addDoc(missing, PARAGRAPH, null);
    commitFixtures();
    const blob = git('hash-object', DOC);
    writeState(rootDir, { [TARGET]: { source: blob } });
    write(DOC, english + '\n```js\nconst x = 1;\n```\n');
    const { plan, packets } = schedule();
    expect(Object.values(packets[0].files).map(file => file.source_path)).toEqual([missing, DOC]);
    expect(plan.targets.find(entry => entry.target === TARGET)).toMatchObject({
      status: 'translate', pending: [0, 1], reused: {}, reasons: { unpaired: 2 },
    });
    expect(schedule({ maxUnits: 1 }).plan.targets.map(entry => entry.source)).toEqual([missing]);
    const output = applyResults({ rootDir, plan, results: [] });
    expect(output.writes).toEqual([]);
    expect(output.state[TARGET].source).toBe(blob);
    expect(fs.readFileSync(path.join(rootDir, TARGET), 'utf8')).toBe(target);
  });

  it('allows refresh to remove text paired with deleted English', () => {
    const english = '# Guide\n\nRead [help](/help).\n';
    const target = '# Anleitung\n\nLesen Sie die [Hilfe](/help).\n';
    addDoc(DOC, english, target);
    commitFixtures();
    write(DOC, '# Guide\n');
    expect(recoverTranslations({ file: TARGET, locale: 'de', oldEnglishPath: DOC, oldEnglish: english, target }).unpairedTarget).toBe(0);
    expect(schedule().plan.targets[0]).toMatchObject({ status: 'refresh', pending: [], reused: { 0: 'Anleitung' } });
  });
});

describe('page labels', () => {
  const source = 'Click **Save changes**.';
  const translation = 'Klicken Sie auf **Änderungen speichern**.';
  const english = `${source}\n\nChoose a **Mode**.\n\nClick **Save changes** again.\n`;
  const german = `${translation}\n\nWählen Sie einen **Modus**.\n\nKlicken Sie erneut auf **Änderungen speichern**.\n`;
  const edited = 'Finally, click **Save changes**.';
  const changed = english.replace('Click **Save changes** again.', edited);

  it('includes only the translated labels named by pending units, in the packet alone', () => {
    addDoc(DOC, english, german);
    commitFixtures();
    write(DOC, changed);
    const { packets, plan } = schedule();
    expect(packets[0].files[TARGET]).toEqual({
      source_path: DOC, existing_translation: TARGET, kind: 'mdx',
      page_labels: { 'Save changes': { source, translation } },
      units: { u2: { type: 'paragraph', source: edited } },
    });
    expect(plan.targets[0]).not.toHaveProperty('page_labels');
  });

  it('uses the shorter English passage even when it comes second', () => {
    const longer = 'Click **Save changes** to update your settings.\n\n';
    const translated = 'Klicken Sie auf **Änderungen speichern**, um Ihre Einstellungen zu aktualisieren.\n\n';
    addDoc(DOC, longer + english, translated + german);
    commitFixtures();
    write(DOC, longer + changed);
    expect(schedule().packets[0].files[TARGET].page_labels).toEqual({ 'Save changes': { source, translation } });
  });

  it('omits page_labels when the page keeps the label in English throughout', () => {
    addDoc(DOC, english, german.replaceAll('Änderungen speichern', 'Save changes'));
    commitFixtures();
    write(DOC, changed);
    expect(schedule().packets[0].files[TARGET]).not.toHaveProperty('page_labels');
  });

  it('omits page_labels when the target page is missing', () => {
    addDoc(DOC, english, null);
    commitFixtures();
    write(DOC, changed);
    expect(schedule().packets[0].files[TARGET]).not.toHaveProperty('page_labels');
  });

  it('shows the label enforced by apply when retrying a quarantined unit', () => {
    addDoc(DOC, english, german);
    commitFixtures();
    write(DOC, changed);
    const hash = unitHash(['paragraph', '', '', edited].join('\0'));
    writeState(rootDir, { [TARGET]: { attempts: { [hash]: 3 } } });
    expect(schedule().plan.quarantined).toEqual([{ target: TARGET, unit: 'u2', source: edited, attempts: 3 }]);
    const { packets, plan } = schedule({ retryQuarantined: true });
    expect(packets[0].files[TARGET].page_labels).toEqual({ 'Save changes': { source, translation } });
    const apply = u2 => applyResults({ rootDir, plan, results: [{ locale: 'de', files: { [TARGET]: { u2 } } }] }).report;
    expect(apply('Klicken Sie zum Schluss auf **Save changes**.').rejected_details).toEqual([
      { target: TARGET, unit: 'u2', reason: 'page_label_untranslated (Save changes)' },
    ]);
    expect(apply('Klicken Sie zum Schluss auf **Änderungen speichern**.')).toMatchObject({ applied: 1, rejected: 0 });
  });
});

describe('unaligned units', () => {
  const LAST = 'Close the register at the end of the day.';
  const BADGE_EN = `# Manage your store\n\n${PARAGRAPH}\n\nClick the badge (<Badge type="x" />) to open it.\n\n${LAST}\n`;
  const BADGE_DE = '# Verwalten Sie Ihren Shop\n\nÖffnen Sie die Einstellungen, um Ihren Shop einzurichten.\n\nÖffnen Sie es mit dem Abzeichen (<Badge type="x" />).\n\nSchließen Sie die Kasse am Ende des Tages.\n';

  it('holds a target whose English is unchanged but whose units do not align', () => {
    addDoc(DOC, BADGE_EN, BADGE_DE);
    commitFixtures();
    writeState(rootDir, { [TARGET]: { source: git('hash-object', DOC) } });
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const { plan, packets, summary } = schedule();
    expect(plan.targets).toEqual([]);
    expect(plan.held_unaligned).toEqual([{ target: TARGET, source: DOC, locale: 'de', unaligned: 2, pending_other: 0 }]);
    expect(summary.held_unaligned).toBe(1);
    expect(packets).toEqual([]);
    expect(stderr).toHaveBeenCalledWith(`holding ${TARGET}: 2 units unaligned, English unchanged\n`);
  });

  it('plans unaligned units beside changed ones when the English changed elsewhere', () => {
    addDoc(DOC, BADGE_EN, BADGE_DE);
    commitFixtures();
    writeState(rootDir, { [TARGET]: { source: git('hash-object', DOC) } });
    write(DOC, BADGE_EN.replace(LAST, 'Close the register before you go home.'));
    const { plan, summary } = schedule();
    expect(plan.targets[0]).toMatchObject({ status: 'translate', pending: [2, 3, 4] });
    expect(plan.targets[0].reasons).toMatchObject({ changed: 1, unaligned: 2 });
    expect(plan.held_unaligned).toEqual([]);
    expect(summary.held_unaligned).toBe(0);
  });

  it('re-translates a unit whose existing translation was rejected, even with the English unchanged', () => {
    const english = `# Manage your store\n\n${PARAGRAPH}\n\nWait 20 days before you retry.\n\n${LAST}\n`;
    const german = '# Verwalten Sie Ihren Shop\n\nÖffnen Sie die Einstellungen, um Ihren Shop einzurichten.\n\nWarten Sie einige Tage, bevor Sie es erneut versuchen.\n\nSchließen Sie die Kasse am Ende des Tages.\n';
    addDoc(DOC, english, german);
    commitFixtures();
    writeState(rootDir, { [TARGET]: { source: git('hash-object', DOC) } });
    const { plan } = schedule();
    expect(plan.targets).toHaveLength(1);
    expect(plan.targets[0]).toMatchObject({ target: TARGET, status: 'translate', pending: [2] });
    expect(plan.targets[0].reasons).toMatchObject({ changed: 1, unaligned: 0 });
    expect(plan.held_unaligned).toEqual([]);
  });

  it('plans nothing for a kbd page whose ja lines start with <kbd> (docs#1006 shape)', () => {
    const english = '# Scanner setup\n\n1. Tap <kbd>Save scanner</kbd> to finish the wizard.\n\nOpen <kbd>Settings</kbd> → <kbd>Barcode Scanning</kbd> to test it.\n\nThe scanner is ready to use.\n';
    const japanese = '# スキャナーの設定\n\n1. <kbd>スキャナーを保存</kbd> をタップしてウィザードを完了します。\n\n<kbd>設定</kbd> → <kbd>バーコードスキャン</kbd> を開いてテストします。\n\nスキャナーを使用する準備ができました。\n';
    addDoc(DOC, english, japanese, ['ja']);
    commitFixtures();
    writeState(rootDir, { [sourceToTranslatedPath(DOC, 'ja')]: { source: git('hash-object', DOC) } });
    const { plan, packets, summary } = schedule({ locales: ['ja'] });
    expect(plan.targets).toEqual([]);
    expect(plan.held_unaligned).toEqual([]);
    expect(packets).toEqual([]);
    expect(summary).toMatchObject({ total: 0, held_unaligned: 0, targets: { unchanged: 1 } });
  });
});

describe('app messages', () => {
  const V2 = 'versioned_docs/version-2.x/guide.mdx';
  const V2_TARGET = sourceToTranslatedPath(V2, 'de');
  const quoting = 'The app says **Your store changed this order.**';
  const pinned = 'The app says “Print the last receipt”.';
  const untranslated = 'The app says "Open the cash drawer".';
  const app_messages = { 'Your store changed this order': ['Ihr Shop hat diese Bestellung geändert.'] };
  beforeEach(() => {
    write('scripts/docs-translation/glossary.json', { de: { 'Print the last receipt': 'Letzten Beleg drucken' } });
    write('scripts/docs-translation/app-messages.json', { tag: '1.2.3', messages: {
      'Open the cash drawer': { fr: ['Ouvrir le tiroir-caisse'] },
      'Print the last receipt': { de: ['Den letzten Beleg drucken'] },
      'Remove the empty table': { de: ['Den leeren Tisch entfernen'] },
      'Your store changed this order': { de: ['Ihr Shop hat diese Bestellung geändert.'], fr: ['Votre boutique a modifié cette commande'] },
    } });
  });

  it('names the same messages in packet and plan, without glossary keys and untranslated ones', () => {
    addDoc(V2, [quoting, pinned, untranslated].join('\n\n'), null);
    commitFixtures();
    const { packets, plan } = schedule();
    expect(plan.targets[0]).toMatchObject({ target: V2_TARGET, pending: [0, 1, 2] });
    expect(plan.targets[0].app_messages).toEqual(app_messages);
    expect(packets[0].files[V2_TARGET].app_messages).toEqual(app_messages);
  });

  it('leaves out version-1.x pages and messages quoted only in reused units', () => {
    addDoc(DOC, quoting, null);
    addDoc(V2, `${quoting}\n\n${PARAGRAPH}\n`, `Die App sagt **Bestellung angepasst.**\n\n${REUSED[3]}\n`);
    commitFixtures();
    write(V2, `${quoting}\n\n${EDITED}\n`);
    const { packets, plan } = schedule();
    expect(plan.targets.map(entry => [entry.target, entry.pending])).toEqual([[TARGET, [0]], [V2_TARGET, [1]]]);
    for (const { target, ...entry } of plan.targets) {
      expect(entry).not.toHaveProperty('app_messages');
      expect(packets[0].files[target]).not.toHaveProperty('app_messages');
    }
  });

  it('keeps a page whose quoted app text leaves out a product name, until that text changes', () => {
    const update = 'Update the WooCommerce POS plugin to continue';
    const texts = text => write('scripts/docs-translation/app-messages.json', { tag: '1.2.3', messages: { [update]: { de: [text] } } });
    const [english, german] = [`A store reads "${update}".`, 'Ein Shop zeigt „Aktualisieren Sie das WCPOS-Plugin“.'];
    texts('Aktualisieren Sie das WCPOS-Plugin');
    addDoc(V2, english, german);
    addDoc(DOC, english, german);
    commitFixtures();
    writeState(rootDir, Object.fromEntries([V2, DOC].map(file => [sourceToTranslatedPath(file, 'de'), { source: git('hash-object', file) }])));
    // The 1.x page describes an older app, so it gets no exemption.
    expect(schedule().plan.targets).toMatchObject([{ target: TARGET, reasons: { changed: 1 } }]);
    texts('Bitte das WCPOS-Plugin aktualisieren');
    expect(schedule().plan.targets.find(entry => entry.target === V2_TARGET)).toMatchObject({
      status: 'translate', pending: [0], reasons: { changed: 1 }, app_messages: { [update]: ['Bitte das WCPOS-Plugin aktualisieren'] },
    });
  });

  it('names the messages of a parked unit, and only of one that quotes any', () => {
    addDoc(V2, [quoting, pinned].join('\n\n'), null);
    commitFixtures();
    const attempts = Object.fromEntries([quoting, pinned].map(source => [unitHash(['paragraph', '', '', source].join('\0')), 3]));
    writeState(rootDir, { [V2_TARGET]: { attempts } });
    expect(schedule().plan.quarantined).toEqual([
      { target: V2_TARGET, unit: 'u0', source: quoting, attempts: 3, app_messages: Object.keys(app_messages) },
      { target: V2_TARGET, unit: 'u1', source: pinned, attempts: 3 },
    ]);
  });
});

describe('quarantine', () => {
  it.each(['mdx', 'json'])('excludes quarantined %s units from pending, reuse, packets, and budget', kind => {
    const source = kind === 'mdx' ? DOC : JSON_SOURCE;
    const target = kind === 'mdx' ? TARGET : JSON_TARGET;
    const hash = kind === 'mdx' ? unitHash(['paragraph', '', '', PARAGRAPH].join('\0')) : jsonHash('first', PARAGRAPH);
    if (kind === 'mdx') addDoc(DOC, PARAGRAPH + '\n\n' + EDITED, null);
    else write(source, { first: PARAGRAPH, second: EDITED });
    commitFixtures();
    expect(QUARANTINE_AFTER).toBe(3);
    writeState(rootDir, { [target]: { attempts: { [hash]: 3 }, partial: { [hash]: REUSED[3] } } });
    const { plan, summary, packets } = schedule({ maxUnits: 1 });
    expect(plan.quarantined).toEqual([{ target, unit: 'u0', source: PARAGRAPH, attempts: 3 }]);
    expect(plan.targets[0]).toMatchObject({ status: 'translate', pending: [1], reused: {}, reasons: { missing: 1 } });
    expect(Object.keys(packets[0].files[target].units)).toEqual(['u1']);
    expect(packets[0].counts.units).toBe(1);
    expect(summary).toMatchObject({ total: 1, quarantined: 1, deferred_units: 0, locales: { de: { units: 1, files: 1 } } });
    if (kind === 'mdx') write(source, PARAGRAPH);
    else write(source, { first: PARAGRAPH });
    const only = schedule();
    expect(only.plan.targets).toEqual([]);
    expect(only.packets).toEqual([]);
    expect(only.summary).toMatchObject({ total: 0, quarantined: 1, targets: { translate: 0, refresh: 0, record: 0 } });
    expect(applyResults({ rootDir, plan: only.plan, results: [] }).state).toEqual(readState(rootDir));
    if (kind === 'mdx') write(source, EDITED);
    else write(source, { first: EDITED });
    const changed = schedule();
    expect(changed.plan.quarantined).toEqual([]);
    expect(changed.plan.targets[0].pending).toEqual([0]);
    expect(changed.summary).toMatchObject({ total: 1, quarantined: 0 });
  });

  it.each(['mdx', 'json'])('plans quarantined %s units as pending with retryQuarantined', kind => {
    const source = kind === 'mdx' ? DOC : JSON_SOURCE;
    const target = kind === 'mdx' ? TARGET : JSON_TARGET;
    const hash = kind === 'mdx' ? unitHash(['paragraph', '', '', PARAGRAPH].join('\0')) : jsonHash('first', PARAGRAPH);
    if (kind === 'mdx') addDoc(DOC, PARAGRAPH + '\n\n' + EDITED, null);
    else write(source, { first: PARAGRAPH, second: EDITED });
    commitFixtures();
    writeState(rootDir, { [target]: { attempts: { [hash]: 3 } } });
    const retry = schedule({ retryQuarantined: true });
    expect(retry.plan.quarantined).toEqual([]);
    expect(retry.plan.targets[0].pending).toEqual([0, 1]);
    expect(retry.summary).toMatchObject({ total: 2, quarantined: 0 });
    const daily = schedule();
    expect(daily.plan.targets[0].pending).toEqual([1]);
    expect(daily.summary).toMatchObject({ total: 1, quarantined: 1 });
  });

  it('does not let quarantined changed text raise a page ahead of English backlog', () => {
    addDoc();
    const backlog = 'versioned_docs/version-1.x/a-backlog.mdx';
    addDoc(backlog, PARAGRAPH, PARAGRAPH);
    commitFixtures();
    write(DOC, ENGLISH.replace(PARAGRAPH, EDITED));
    write(TARGET, GERMAN.replace(REUSED[4], 'Print a receipt for your customers.'));
    writeState(rootDir, { [TARGET]: { attempts: { [unitHash(['paragraph', '', '', EDITED].join('\0'))]: 3 } } });
    const { plan, summary } = schedule({ maxUnits: 1 });
    expect(plan.targets.map(entry => entry.source)).toEqual([backlog]);
    expect(schedule().plan.targets.find(entry => entry.source === DOC)).toMatchObject({ pending: [4], reasons: { changed: 0, english: 1 } });
    expect(summary).toMatchObject({ total: 1, quarantined: 1, deferred_units: 1 });
  });
});

describe('per-row attempt keys', () => {
  const HEADER = '| Field | Type | Description |';
  const TABLES = ['# Fields', `${HEADER}\n| --- | --- | --- |\n| \`id\` | integer | The order ID. |`,
    '## Totals', `${HEADER}\n| --- | --- | --- |\n| \`total\` | string | The order total. |`,
    '## Lines', `${HEADER}\n| --- | --- | --- |\n| \`qty\` | integer | The line quantity. |`].join('\n\n') + '\n';
  const H = unitHash(['paragraph', '', '', HEADER].join('\0'));

  it('attemptKeys suffixes repeated hashes by occurrence', () => {
    expect(attemptKeys(['a', 'b', 'a', 'a'])).toEqual(['a', 'b', 'a#1', 'a#2']);
    expect(attemptKeys([])).toEqual([]);
  });

  it.each([[`${H}#1`, 'u4', [1, 7], 4], [H, 'u1', [4, 7], 1]])('quarantines only the row whose attempt key %s reached the limit', (key, unit, kept, dropped) => {
    addDoc(DOC, TABLES, null);
    commitFixtures();
    writeState(rootDir, { [TARGET]: { attempts: { [key]: 3 } } });
    const { plan } = schedule();
    expect(plan.quarantined).toEqual([{ target: TARGET, unit, source: HEADER, attempts: 3 }]);
    expect(plan.targets[0].pending).toEqual(expect.arrayContaining(kept));
    expect(plan.targets[0].pending).not.toContain(dropped);
  });
});

describe('JSON worklist', () => {
  it('schedules new keys, changed messages, and identical short messages independently', () => {
    const english = { save: { message: 'Save', description: 'Button' }, open: 'Open', ok: 'OK', number: '123' };
    write(JSON_SOURCE, english);
    write(JSON_TARGET, { save: { message: 'Speichern' }, open: 'Öffnen', ok: 'OK', number: '123' });
    commitFixtures();
    write(JSON_SOURCE, { ...english, save: { message: 'Save now', description: 'Button' }, next: 'Continue' });
    const { plan, packets, summary } = schedule();
    expect(summary.total).toBe(3);
    expect(plan.targets[0]).toMatchObject({ kind: 'json', pending: [0, 2, 4], reused: { 1: 'Öffnen', 3: '123' },
      reasons: { missing: 0, changed: 2, english: 1 } });
    expect(packets[0].files[JSON_TARGET]).toEqual({ source_path: JSON_SOURCE, existing_translation: JSON_TARGET,
      kind: 'json', units: { u0: { type: 'json', key: 'save', source: 'Save now', description: 'Button' },
        u2: { type: 'json', key: 'ok', source: 'OK' }, u4: { type: 'json', key: 'next', source: 'Continue' } } });
    writeState(rootDir, { [JSON_TARGET]: { same: [jsonHash('ok', 'OK')],
      partial: { [jsonHash('save', 'Save now')]: 'Jetzt speichern' } } });
    expect(schedule().plan.targets[0]).toMatchObject({ pending: [4], reused: { 0: 'Jetzt speichern', 1: 'Öffnen', 2: 'OK', 3: '123' },
      reasons: { missing: 0, changed: 1, english: 0 } });
  });

  it.each([null, '{invalid'])('reuses partials for a missing or invalid JSON target (%s)', target => {
    write(JSON_SOURCE, { save: 'Save', open: { message: 'Open' } });
    if (target !== null) write(JSON_TARGET, target);
    commitFixtures();
    writeState(rootDir, { [JSON_TARGET]: { partial: { [jsonHash('save', 'Save')]: 'Speichern' } } });
    expect(schedule().plan.targets[0]).toMatchObject({ pending: [1], reused: { 0: 'Speichern' }, reasons: { missing: 1, changed: 0, english: 0 } });
  });

  it('reuses accepted partials while an MDX target is missing', () => {
    addDoc(DOC, ENGLISH, null);
    commitFixtures();
    const hash = unitHash(['paragraph', '', '', PARAGRAPH].join('\0'));
    writeState(rootDir, { [TARGET]: { partial: { [hash]: REUSED[3] } } });
    expect(schedule().plan.targets[0]).toMatchObject({ pending: [0, 1, 2, 4, 5], reused: { 3: REUSED[3] }, reasons: { missing: 5, changed: 0, english: 0 } });
  });

  it('walks untracked English JSON and reuses target messages without a baseline', () => {
    commitFixtures();
    write(JSON_SOURCE, { save: 'Save', open: 'Open', next: 'Continue' });
    write(JSON_TARGET, { save: { message: 'Speichern' }, open: '', next: { message: 7 } });
    expect(git('ls-files', 'i18n/en')).toBe('');
    expect(schedule().plan.targets[0]).toMatchObject({ pending: [1, 2], reused: { 0: 'Speichern' }, reasons: { changed: 2 } });
  });

  it('refreshes for description-only changes and then reports zero work with matching state', () => {
    write(JSON_SOURCE, { save: { message: 'Save', description: 'Old context' } });
    write(JSON_TARGET, { save: { message: 'Speichern', description: 'Old context' } });
    commitFixtures();
    expect(schedule().plan.targets[0].status).toBe('record');
    write(JSON_SOURCE, { save: { message: 'Save', description: 'New context' } });
    expect(schedule().plan.targets[0]).toMatchObject({ status: 'refresh', pending: [], reused: { 0: 'Speichern' } });
    git('hash-object', '-w', JSON_SOURCE);
    writeState(rootDir, { [JSON_TARGET]: { source: git('hash-object', JSON_SOURCE) } });
    expect(schedule().summary).toMatchObject({ total: 0, targets: { unchanged: 1 } });
  });
});

describe('ordering, limits, and packets', () => {
  it('excludes version-0.4.x, queues 2.x, respects AUDIT_EXCLUDE, and ignores untracked MDX', () => {
    for (const version of ['version-0.4.x', 'version-2.x', 'version-1.x']) {
      addDoc(`versioned_docs/${version}/guide.mdx`, PARAGRAPH, null);
      write(`i18n/en/docs/${version}.json`, { title: 'Guide' });
    }
    commitFixtures();
    write('versioned_docs/version-1.x/untracked.md', PARAGRAPH);
    const paths = schedule().plan.targets.map(entry => entry.source).sort();
    expect(paths).toEqual(['i18n/en/docs/version-1.x.json', 'i18n/en/docs/version-2.x.json', DOC, 'versioned_docs/version-2.x/guide.mdx']);
    vi.stubEnv('AUDIT_EXCLUDE', 'version-1\\.x');
    expect(schedule().plan.targets).toHaveLength(4);
  });

  it('prioritizes JSON, changed MDX, English MDX, then missing MDX; never caps refresh or record', () => {
    const changed = 'versioned_docs/version-1.x/z-changed.mdx';
    const english = 'versioned_docs/version-1.x/y-english.mdx';
    const missing = 'versioned_docs/version-1.x/a-missing.mdx';
    const refresh = 'versioned_docs/version-1.x/refresh.mdx';
    addDoc(changed, PARAGRAPH, REUSED[3]);
    addDoc(english, PARAGRAPH, PARAGRAPH);
    addDoc(missing, PARAGRAPH, null);
    addDoc(refresh, PARAGRAPH, REUSED[3]);
    addDoc();
    write(JSON_SOURCE, { save: 'Save' });
    commitFixtures();
    write(changed, EDITED);
    write(refresh, PARAGRAPH + '\n\n```js\nconst x = 1;\n```\n');
    const unlimited = schedule();
    expect(Object.values(unlimited.packets[0].files).map(file => file.source_path)).toEqual([JSON_SOURCE, changed, english, missing]);
    const capped = schedule({ maxUnits: 1 });
    expect(capped.summary).toMatchObject({ total: 1, deferred_units: 3,
      targets: { translate: 1, refresh: 1, record: 1, unchanged: 0, deferred: 3 } });
    expect(capped.plan.targets.map(entry => entry.status).sort()).toEqual(['record', 'refresh', 'translate']);
    expect(capped.plan.targets.map(entry => entry.target)).toEqual(capped.plan.targets.map(entry => entry.target).sort());
  });

  it('takes or defers every locale of each source together, even when the first group exceeds the cap', () => {
    addDoc('versioned_docs/version-1.x/b.md', PARAGRAPH, null);
    addDoc('versioned_docs/version-1.x/a.md', PARAGRAPH, null);
    commitFixtures();
    const result = schedule({ locales: ['de', 'es', 'fr'], maxUnits: 1 });
    expect(result.summary).toMatchObject({ total: 3, deferred_units: 3, targets: { translate: 3, deferred: 3 } });
    expect(result.plan.targets.map(entry => entry.source)).toEqual(Array(3).fill('versioned_docs/version-1.x/a.md'));
    expect(result.packets.map(packet => packet.locale)).toEqual(['es', 'fr', 'de']);
    expect(result.packets[0]).toMatchObject({ locale_name: 'Spanish', glossary: {}, locale_notes: null });
    expect(schedule({ maxUnits: 2 }).summary).toMatchObject({ total: 2, deferred_units: 0 });
  });

  it('takes an over-cap group alone once it is the oldest change, so newer small groups cannot starve it', () => {
    const BIG = 'versioned_docs/version-1.x/big.mdx';
    const A = 'versioned_docs/version-1.x/a.mdx';
    const B = 'versioned_docs/version-1.x/b.mdx';
    const C = 'versioned_docs/version-1.x/c.mdx';
    const GERMAN_ONE_LINE = 'Öffnen Sie die Einstellungen, um Ihren Shop einzurichten.\n';
    for (const file of [A, B, C]) addDoc(file, PARAGRAPH + '\n', GERMAN_ONE_LINE);
    vi.stubEnv('GIT_COMMITTER_DATE', '2026-01-01T00:00:00Z');
    commitFixtures();

    write(A, EDITED + '\n');
    write(B, EDITED + '\n');
    vi.stubEnv('GIT_COMMITTER_DATE', '2026-01-02T00:00:00Z');
    commitFixtures();

    const text = Array.from({ length: 1700 }, (_, i) => `Step ${i} explains how to configure the store.`).join('\n\n') + '\n';
    addDoc(BIG, text, null);
    vi.stubEnv('GIT_COMMITTER_DATE', '2026-01-03T00:00:00Z');
    commitFixtures();

    const run1 = schedule({ maxUnits: 1500 });
    expect(run1.plan.targets.filter(entry => entry.status === 'translate').map(entry => entry.source)).toEqual([A, B]);
    expect(run1.summary.deferred_units).toBeGreaterThanOrEqual(1700);

    git('rm', A, B, sourceToTranslatedPath(A, 'de'), sourceToTranslatedPath(B, 'de'));
    write(C, EDITED + '\n');
    vi.stubEnv('GIT_COMMITTER_DATE', '2026-01-04T00:00:00Z');
    commitFixtures();

    const run2 = schedule({ maxUnits: 1500 });
    expect(run2.plan.targets.filter(entry => entry.status === 'translate').map(entry => entry.source)).toEqual([BIG]);
    expect(run2.summary.total).toBeGreaterThanOrEqual(1700);
    expect(run2.summary.deferred_units).toBe(1);
  });

  it('takes --first pages ahead of higher-priority groups under the cap', () => {
    addDoc('versioned_docs/version-1.x/a-first.mdx', PARAGRAPH, null);
    addDoc('versioned_docs/version-1.x/z-new/page.mdx', PARAGRAPH, null);
    commitFixtures();
    expect(schedule({ maxUnits: 1 }).plan.targets.map(e => e.source)).toEqual(['versioned_docs/version-1.x/a-first.mdx']);
    expect(schedule({ maxUnits: 1, first: ['versioned_docs/version-1.x/z-new'] }).plan.targets.map(e => e.source))
      .toEqual(['versioned_docs/version-1.x/z-new/page.mdx']);
    expect(schedule({ maxUnits: 1, first: ['versioned_docs/version-1.x/z-new/page.mdx'] }).plan.targets.map(e => e.source))
      .toEqual(['versioned_docs/version-1.x/z-new/page.mdx']);
  });

  it('ranks --first groups by the first matching entry, then priority and path', () => {
    const a = 'versioned_docs/version-1.x/a.mdx';
    const b = 'versioned_docs/version-1.x/b/page.mdx';
    const c = 'versioned_docs/version-1.x/c.mdx';
    for (const file of [a, b, c]) addDoc(file, PARAGRAPH, null);
    commitFixtures();
    expect(schedule({ maxUnits: 1, first: [c, 'versioned_docs/version-1.x/b'] }).plan.targets.map(e => e.source)).toEqual([c]);
    expect(schedule({ maxUnits: 1, first: ['versioned_docs/version-1.x/b', c] }).plan.targets.map(e => e.source)).toEqual([b]);
    expect(schedule({ maxUnits: 2, first: [c, 'versioned_docs/version-1.x/b'] }).plan.targets.map(e => e.source)).toEqual([b, c]);
    expect(schedule({ maxUnits: 1 }).plan.targets.map(e => e.source)).toEqual([a]);
  });

  it('does not treat --first as a bare string prefix', () => {
    addDoc('versioned_docs/version-1.x/a-first.mdx', PARAGRAPH, null);
    addDoc('versioned_docs/version-1.x/z-new/page.mdx', PARAGRAPH, null);
    commitFixtures();
    expect(schedule({ maxUnits: 1, first: ['versioned_docs/version-1.x/z-ne'] }).plan.targets.map(e => e.source))
      .toEqual(['versioned_docs/version-1.x/a-first.mdx']);
  });

  it('defers only a --first group that does not fit and keeps filling the run', () => {
    addDoc('versioned_docs/version-1.x/a-small.mdx', PARAGRAPH, null);
    addDoc('versioned_docs/version-1.x/b-big.mdx', `${PARAGRAPH}\n\nPrint a receipt for your customers.\n\nClose the register at the end of the day.\n`, null);
    addDoc('versioned_docs/version-1.x/c-backlog.mdx', PARAGRAPH, null);
    commitFixtures();
    const sources = result => result.plan.targets.map(e => e.source);
    const first = schedule({ maxUnits: 3, first: ['versioned_docs/version-1.x/a-small.mdx', 'versioned_docs/version-1.x/b-big.mdx'] });
    expect(sources(first)).toEqual(['versioned_docs/version-1.x/a-small.mdx', 'versioned_docs/version-1.x/c-backlog.mdx']);
    expect(first.summary.deferred_units).toBe(3);
    // Backlog groups keep the stop rule: once one does not fit, later groups wait.
    expect(sources(schedule({ maxUnits: 3 }))).toEqual(['versioned_docs/version-1.x/a-small.mdx']);
  });

  it('uses all 11 locales by default', () => {
    addDoc(DOC, PARAGRAPH, null);
    commitFixtures();
    const { packets, summary } = buildWorklist({ rootDir });
    expect(packets.map(packet => packet.locale)).toEqual(LOCALES);
    expect(packets.map(packet => packet.locale_name)).toEqual(['Spanish', 'French', 'German', 'Dutch', 'Japanese',
      'Portuguese (Brazil)', 'Korean', 'Italian', 'Arabic', 'Hindi (India)', 'Chinese (Simplified)']);
    expect(summary.total).toBe(11);
  });

  it('splits packets at target boundaries using decoded characters and includes oversized targets', () => {
    const text = '---\ntitle: "Say \\"hello\\""\n---\n';
    for (const name of ['c', 'a', 'b']) addDoc(`versioned_docs/version-1.x/${name}.mdx`, text, null);
    commitFixtures();
    expect(PACKET_MAX_CHARS).toBe(30000);
    const result = schedule({ packetMaxChars: 22 });
    expect(result.packets.map(packet => packet.counts)).toEqual([{ units: 2, files: 2, chars: 22 }, { units: 1, files: 1, chars: 11 }]);
    expect(Object.values(result.packets[0].files).map(file => file.source_path)).toEqual([
      'versioned_docs/version-1.x/a.mdx', 'versioned_docs/version-1.x/b.mdx',
    ]);
    expect(schedule({ packetMaxChars: 1 }).packets.map(packet => packet.counts.chars)).toEqual([11, 11, 11]);
  });

  it('starts a new packet after packetMaxFiles files', () => {
    for (const name of ['c', 'a', 'b']) addDoc(`versioned_docs/version-1.x/${name}.mdx`, PARAGRAPH, null);
    commitFixtures();
    expect(PACKET_MAX_FILES).toBe(20);
    expect(schedule({ packetMaxFiles: 2 }).packets.map(packet => packet.counts.files)).toEqual([2, 1]);
    expect(schedule().packets.map(packet => packet.counts.files)).toEqual([3]);
  });
});

describe('open i18n-round holds', () => {
  const A = 'versioned_docs/version-2.x/a.mdx';
  const B = 'versioned_docs/version-2.x/b.mdx';
  function roundFixture({ round = true } = {}) {
    addDoc(A, PARAGRAPH, null);
    addDoc(B, EDITED, null);
    commitFixtures();
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    if (!round) return;
    git('checkout', '-q', '-b', 'round');
    write(sourceToTranslatedPath(A, 'de'), REUSED[3]);
    commitFixtures();
    git('update-ref', 'refs/remotes/origin/i18n-round/x', 'HEAD');
    git('checkout', '-q', '-');
  }
  const sourcesOf = result => [...new Set(result.plan.targets.map(entry => entry.source))];

  it('skips, in every locale, a page an open round has translated', () => {
    roundFixture();
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const held = buildWorklist({ rootDir, holdRounds: 'main' });
    expect(sourcesOf(held)).toEqual([B]);
    expect(held.plan.targets).toHaveLength(LOCALES.length);
    expect(held.plan.quarantined).toEqual([]);
    expect(held.packets.flatMap(packet => Object.values(packet.files).map(file => file.source_path))).toEqual(Array(LOCALES.length).fill(B));
    expect(held.summary.held).toEqual([A]);
    expect(stderr).toHaveBeenCalledWith('holding 1 page(s) for open i18n-round branches\n');
  });

  it('holds a JSON source whose translation an open round changes', () => {
    write(JSON_SOURCE, { save: 'Save' });
    commitFixtures();
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-q', '-b', 'round');
    write(JSON_TARGET, { save: 'Speichern' });
    commitFixtures();
    git('update-ref', 'refs/remotes/origin/i18n-round/x', 'HEAD');
    git('checkout', '-q', '-');
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const held = buildWorklist({ rootDir, holdRounds: 'main' });
    expect(held.summary.held).toContain(JSON_SOURCE);
    expect(held.plan.targets.filter(entry => entry.source === JSON_SOURCE)).toEqual([]);
  });

  it('plans the page as before without holdRounds', () => {
    roundFixture();
    const plain = buildWorklist({ rootDir });
    expect(sourcesOf(plain)).toEqual([A, B]);
    expect(plain.plan.targets).toHaveLength(2 * LOCALES.length);
    expect(plain.summary).not.toHaveProperty('held');
  });

  it('holds nothing when no round branch exists', () => {
    roundFixture({ round: false });
    const held = buildWorklist({ rootDir, holdRounds: 'main' });
    const plain = buildWorklist({ rootDir });
    expect(held.summary.held).toEqual([]);
    expect(held.plan).toEqual(plain.plan);
    expect(held.packets).toEqual(plain.packets);
    expect(sourcesOf(held)).toEqual([A, B]);
  });
});

describe('worklist CLI', () => {
  it('writes named packets and plan, prints one summary line, and removes stale packets on a zero-work run', () => {
    addDoc(DOC, PARAGRAPH, null);
    commitFixtures();
    write('out/stale.json', '{}');
    write('out/keep.txt', 'Keep');
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const out = path.join(rootDir, 'out');
    const planFile = path.join(rootDir, 'plans/plan.json');
    const args = ['--root', rootDir, '--out', out, '--plan', planFile, '--locale', 'de', '--locale', 'es', '--max-units', '1'];
    const expected = schedule({ locales: ['de', 'es'], maxUnits: 1 });
    runCli(args);
    expect(fs.readdirSync(out).sort()).toEqual(['de-01.json', 'es-01.json', 'keep.txt']);
    expect(fs.readFileSync(path.join(out, 'es-01.json'), 'utf8')).toBe(JSON.stringify(expected.packets[0], null, 2) + '\n');
    expect(fs.readFileSync(planFile, 'utf8')).toBe(JSON.stringify(expected.plan, null, 2) + '\n');
    expect(stdout).toHaveBeenCalledTimes(1);
    expect(stdout).toHaveBeenLastCalledWith(JSON.stringify(expected.summary) + '\n');
    expect(fs.existsSync(path.join(rootDir, STATE_PATH))).toBe(false);
    for (const locale of ['de', 'es']) write(sourceToTranslatedPath(DOC, locale), REUSED[3]);
    commitFixtures();
    writeState(rootDir, Object.fromEntries(['de', 'es'].map(locale => [sourceToTranslatedPath(DOC, locale), { source: git('hash-object', DOC) }])));
    runCli(args);
    expect(JSON.parse(stdout.mock.calls[1][0]).total).toBe(0);
    expect(fs.readdirSync(out)).toEqual(['keep.txt']);
    expect(JSON.parse(fs.readFileSync(planFile, 'utf8'))).toEqual({ targets: [], quarantined: [], held_unaligned: [] });
  });

  it('writes the plan with --first pages taken ahead of other groups', () => {
    const first = 'versioned_docs/version-1.x/z-new/page.mdx';
    addDoc(DOC, PARAGRAPH, null);
    addDoc(first, PARAGRAPH, null);
    commitFixtures();
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const out = path.join(rootDir, 'out');
    const planFile = path.join(rootDir, 'plan.json');
    runCli(['--root', rootDir, '--out', out, '--plan', planFile, '--locale', 'de', '--max-units', '1', '--first', first]);
    expect(JSON.parse(fs.readFileSync(planFile, 'utf8'))).toEqual(schedule({ maxUnits: 1, first: [first] }).plan);
  });

  it('writes the plan with quarantined units retried for --retry-quarantined, which takes no value', () => {
    addDoc(DOC, PARAGRAPH + '\n\n' + EDITED, null);
    commitFixtures();
    writeState(rootDir, { [TARGET]: { attempts: { [unitHash(['paragraph', '', '', PARAGRAPH].join('\0'))]: 3 } } });
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const out = path.join(rootDir, 'out');
    const planFile = path.join(rootDir, 'plan.json');
    runCli(['--root', rootDir, '--out', out, '--plan', planFile, '--retry-quarantined', '--locale', 'de']);
    const expected = schedule({ retryQuarantined: true }).plan;
    expect(expected).not.toEqual(schedule().plan);
    expect(JSON.parse(fs.readFileSync(planFile, 'utf8'))).toEqual(expected);
  });

  it.each([
    [[], '--out is required'], [['--out', 'out'], '--plan is required'],
    [['--locale', 'xx'], 'Unknown locale: xx'], [['--out'], 'Missing value for --out'],
    [['--first'], 'Missing value for --first'], [['--hold-rounds'], 'Missing value for --hold-rounds'],
    [['--wat'], 'Unknown argument: --wat'],
    ...['0', '1.5', 'NaN', '9007199254740992'].map(value => [['--max-units', value], '--max-units must be a positive integer']),
  ])('rejects invalid arguments %j', (args, message) => {
    expect(() => runCli(args)).toThrow(message);
  });

  it('reports errors on stderr with exit code 2', () => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, '../docs-translation/worklist.js'), '--locale', 'xx'], { encoding: 'utf8' });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Unknown locale: xx');
    expect(result.stdout).toBe('');
  });
});
