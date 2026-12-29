const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  AUDIT_DEPRIORITIZE_DEFAULT,
  getSourcePath,
  sourceToTranslatedPath,
  localeOf,
  lineToProse,
  isSignificantProse,
  findUntranslatedProps,
  findLeftoverProse,
  headingAnchors,
  findMissingSections,
  findMissingJsonKeys,
  isStub,
  listIncompleteSources,
  buildTranslationAudit,
  auditSeverityRank,
  LOCALES,
  main,
} = require('../check-translation-completeness');

describe('path mapping', () => {
  it('maps a versioned translation path to its English source', () => {
    expect(
      getSourcePath('i18n/de/docusaurus-plugin-content-docs/version-1.x/templates/customise.mdx')
    ).toBe('versioned_docs/version-1.x/templates/customise.mdx');
  });

  it('maps a current translation path to docs/', () => {
    expect(
      getSourcePath('i18n/ko/docusaurus-plugin-content-docs/current/getting-started/index.mdx')
    ).toBe('docs/getting-started/index.mdx');
  });

  it('round-trips source -> translated', () => {
    const src = 'versioned_docs/version-1.x/stores/setup.mdx';
    expect(sourceToTranslatedPath(src, 'zh-CN')).toBe(
      'i18n/zh-CN/docusaurus-plugin-content-docs/version-1.x/stores/setup.mdx'
    );
  });

  it('extracts the locale', () => {
    expect(localeOf('i18n/pt-BR/docusaurus-plugin-content-docs/version-1.x/x.mdx')).toBe('pt-BR');
  });
});

describe('lineToProse', () => {
  it('extracts the value of a user-facing JSX prop', () => {
    expect(lineToProse('  <AccordionItem question="How do I delete a store?">')).toContain(
      'How do I delete a store?'
    );
  });

  it('extracts image caption text but drops the tags', () => {
    const p = lineToProse('<p class="image-caption">Checkout Settings in the Checkout Modal</p>');
    expect(p).toBe('Checkout Settings in the Checkout Modal');
  });

  it('drops inline code, links targets and technical attributes', () => {
    const p = lineToProse('- See [Reports](/reports) and run `wp pos sync` on `wp-admin`');
    expect(p).not.toContain('/reports');
    expect(p).not.toContain('wp pos sync');
    expect(p).toContain('See');
    expect(p).toContain('Reports');
  });
});

describe('isSignificantProse', () => {
  it('accepts a real multi-word phrase', () => {
    expect(isSignificantProse('How do I add my store logo')).toBe(true);
  });

  it('rejects a single hyphenated identifier (no whitespace)', () => {
    expect(isSignificantProse('wp-emoji-styles')).toBe(false);
    expect(isSignificantProse('classic-theme-styles')).toBe(false);
  });

  it('rejects single words', () => {
    expect(isSignificantProse('Checkout')).toBe(false);
  });
});

describe('findUntranslatedProps', () => {
  const source = `import AccordionItem from 'x';

<AccordionItem question="How do I delete a store?">
<Image alt="Tax settings screen" img="/x.png" />
`;

  it('flags a prop value left identical to the English source', () => {
    const translated = `import AccordionItem from 'x';

<AccordionItem question="How do I delete a store?">
<Image alt="Pantalla de ajustes de impuestos" img="/x.png" />
`;
    const hits = findUntranslatedProps(source, translated);
    expect(hits).toContain('question="How do I delete a store?"');
    expect(hits).not.toContain('alt="Pantalla de ajustes de impuestos"');
  });

  it('passes when every prop value is translated', () => {
    const translated = `import AccordionItem from 'x';

<AccordionItem question="¿Cómo elimino una tienda?">
<Image alt="Pantalla de ajustes de impuestos" img="/x.png" />
`;
    expect(findUntranslatedProps(source, translated)).toHaveLength(0);
  });

  it('does not flag a technical prop (img/to) that must stay identical', () => {
    const translated = `<Image alt="captura" img="/x.png" />`;
    expect(findUntranslatedProps('<Image alt="screenshot" img="/x.png" />', translated)).toHaveLength(0);
  });

  it('flags a CommonMark image title tooltip left identical to the English source', () => {
    const src = '![Payment gateways](/x.png "An example of Payment Gateway settings in WCPOS")\n';
    const translated = '![Pasarelas de pago](/x.png "An example of Payment Gateway settings in WCPOS")\n';
    expect(findUntranslatedProps(src, translated)).toContain(
      'title="An example of Payment Gateway settings in WCPOS"',
    );
  });

  it('passes when the CommonMark image title tooltip is translated', () => {
    const src = '![Payment gateways](/x.png "An example of Payment Gateway settings in WCPOS")\n';
    const translated =
      '![Pasarelas de pago](/x.png "Un ejemplo de la configuración de pasarelas de pago en WCPOS")\n';
    expect(findUntranslatedProps(src, translated)).toHaveLength(0);
  });

  it('flags a parenthesized CommonMark title tooltip left identical to the English source', () => {
    const src = '[Payment gateways](/x.png (An example of Payment Gateway settings in WCPOS))\n';
    const translated = '[Pasarelas de pago](/x.png (An example of Payment Gateway settings in WCPOS))\n';
    expect(findUntranslatedProps(src, translated)).toContain(
      'title="An example of Payment Gateway settings in WCPOS"',
    );
  });

  it('passes when the parenthesized CommonMark title tooltip is translated', () => {
    const src = '[Payment gateways](/x.png (An example of Payment Gateway settings in WCPOS))\n';
    const translated =
      '[Pasarelas de pago](/x.png (Un ejemplo de la configuración de pasarelas de pago en WCPOS))\n';
    expect(findUntranslatedProps(src, translated)).toHaveLength(0);
  });

  it('does not flag allowlisted product/platform labels (prop or title), but still flags real leaks', () => {
    const src =
      '<DownloadButton label="Mac (Apple Silicon)" />\n<Card title="Stripe Terminal" />\n<Card title="WCPOS WPML" />\n\n![iOS build](/y.png "iOS (TestFlight)")\n\n<AccordionItem question="How do I install it?">\n';
    const hits = findUntranslatedProps(src, src);
    expect(hits).not.toContain('label="Mac (Apple Silicon)"'); // allowlisted — kept on purpose
    expect(hits).not.toContain('title="Stripe Terminal"'); // allowlisted product name
    expect(hits).not.toContain('title="WCPOS WPML"'); // allowlisted extension name
    expect(hits).not.toContain('title="iOS (TestFlight)"'); // allowlisted — kept on purpose
    expect(hits).toContain('question="How do I install it?"'); // genuine leak — still flagged
  });

  it('does not flag the terminal gateway names kept verbatim on extensions/index', () => {
    const src = [
      '<LinkCard title="Square Terminal" />',
      '<LinkCard title="PayPal Reader (Zettle)" />',
      '<LinkCard title="Mollie Terminal" />',
      '<LinkCard title="Mercado Pago Terminal" />',
      '<LinkCard title="Windcave Terminal" />',
      '<LinkCard title="PayArc Terminal" />',
      '<LinkCard title="Authorize.net Tap to Pay" />',
      '<LinkCard title="Email Invoice" />',
      '',
    ].join('\n');
    expect(findUntranslatedProps(src, src)).toEqual(['title="Email Invoice"']);
  });

  it('does not flag the WCPOS Pro requirement label', () => {
    const src = [
      '<RequirementItem label="WCPOS Pro">Version 2.0.0 or newer</RequirementItem>',
      '<RequirementItem label="Square account">An active Square seller account</RequirementItem>',
      '',
    ].join('\n');
    expect(findUntranslatedProps(src, src)).toEqual(['label="Square account"']);
  });

  it('does not flag the Epson, receipt-template and tax-plugin names', () => {
    const src = [
      '<LinkCard title="Epson Secure Printing" />',
      '<LinkCard title="Server Direct Print" />',
      '<FeatureCard title="Minimal / Modern" />',
      '<FeatureCard title="PHP (Legacy)" />',
      '<LinkCard title="Email Invoice" />',
      '',
    ].join('\n');
    expect(findUntranslatedProps(src, src)).toEqual(['title="Email Invoice"']);
  });
});

describe('findLeftoverProse', () => {
  const source = `The Checkout Settings page controls payment gateways.

Each gateway can be enabled or disabled for the POS.
`;

  it('flags a paragraph left in English', () => {
    const translated = `Die Checkout-Einstellungsseite steuert Zahlungsgateways.

Each gateway can be enabled or disabled for the POS.
`;
    const hits = findLeftoverProse(source, translated);
    expect(hits.some((h) => h.includes('Each gateway can be enabled or disabled'))).toBe(true);
  });

  it('passes a fully translated document', () => {
    const translated = `Die Checkout-Einstellungsseite steuert Zahlungsgateways.

Jedes Gateway kann für das POS aktiviert oder deaktiviert werden.
`;
    expect(findLeftoverProse(source, translated)).toHaveLength(0);
  });

  it('does not flag machine content inside JSX template-literal children', () => {
    // <Recipe>{`...`}</Recipe> blocks hold mustache template code that must stay
    // byte-identical across locales (receipts/receipt-data.mdx).
    const source = `Some intro prose about templates.

<Recipe title="Line savings">{\`
{{#lines}}
  <span>{{i18n.savings}}: -{{line_savings_display}}</span>
{{/lines}}
\`}</Recipe>
`;
    const translated = `Etwas einleitender Text über Vorlagen.

<Recipe title="Zeilenersparnis">{\`
{{#lines}}
  <span>{{i18n.savings}}: -{{line_savings_display}}</span>
{{/lines}}
\`}</Recipe>
`;
    expect(findLeftoverProse(source, translated)).toHaveLength(0);
  });

  it('still flags untranslated user-facing labels inside non-machine prop arrays', () => {
    // zones/keys/summary arrays carry rendered labels — only the named
    // machine-data props (fields, facsimile, preview, segments) are exempt.
    const source = `Intro prose for the zone map.

<ReceiptAnatomy zones={[
  { id: 'store', anchor: '#store', label: "Store header section shown to customers" },
  { id: 'order', anchor: '#order', label: "Order and people details block" },
  { id: 'lines', anchor: '#lines', label: "Line items purchased in this order" },
]} />
`;
    const translated = `Einleitung für die Zonenkarte.

<ReceiptAnatomy zones={[
  { id: 'store', anchor: '#store', label: "Store header section shown to customers" },
  { id: 'order', anchor: '#order', label: "Order and people details block" },
  { id: 'lines', anchor: '#lines', label: "Line items purchased in this order" },
]} />
`;
    expect(findLeftoverProse(source, translated).length).toBeGreaterThanOrEqual(3);
  });

  it('does not flag data lines inside machine-data prop arrays', () => {
    // fields={[ ... ]} arrays hold field names and sample values that must stay
    // identical across locales (receipts/receipt-data.mdx FieldIndex blocks).
    const source = `Intro prose for the field index.

<FieldIndex fields={[
  {
    name: 'line_regular_total', type: 'number', badges: ['money', 'nullable', 'variants'],
    sample: [{ k: 'line_regular_total', v: '34' }, { k: 'line_regular_total_display', v: '"$34.00"', str: true }],
  },
]} />
`;
    const translated = `Einleitung für den Feldindex.

<FieldIndex fields={[
  {
    name: 'line_regular_total', type: 'number', badges: ['money', 'nullable', 'variants'],
    sample: [{ k: 'line_regular_total', v: '34' }, { k: 'line_regular_total_display', v: '"$34.00"', str: true }],
  },
]} />
`;
    expect(findLeftoverProse(source, translated)).toHaveLength(0);
  });

  it('does not flag allowlisted product names left verbatim in prose', () => {
    const source = `Stripe Terminal

WCPOS WP Multilang

Each gateway can be enabled or disabled for the POS.
`;
    const translated = `Stripe Terminal

WCPOS WP Multilang

Jedes Gateway kann für das POS aktiviert oder deaktiviert werden.
`;
    expect(findLeftoverProse(source, translated)).toHaveLength(0);
  });

  it('does not flag WooCommerce plugin/theme proper-noun list items', () => {
    // Regression: settings/wp-admin/customer-tax-ids lists third-party plugin
    // names verbatim; these must NOT count as untranslated English, or the
    // sweep loops forever on a file it can never "complete".
    const source = `Detected plugins include:

- WooCommerce EU VAT Number
- EU VAT for WooCommerce (WPFactory)
- WooCommerce Germanized / Germanized Pro
- Brazilian Market on WooCommerce / Extra Checkout Fields for Brazil
- NIF/CIF Spain

Switch to Twenty Twenty-Four to rule out a theme conflict.
`;
    const translated = `Los plugins detectados incluyen:

- WooCommerce EU VAT Number
- EU VAT for WooCommerce (WPFactory)
- WooCommerce Germanized / Germanized Pro
- Brazilian Market on WooCommerce / Extra Checkout Fields for Brazil
- NIF/CIF Spain

Cambia a Twenty Twenty-Four para descartar un conflicto de tema.
`;
    expect(findLeftoverProse(source, translated)).toHaveLength(0);
  });

  it('does not count the terminal gateway names as leftover prose', () => {
    const src = [
      '<LinkCard title="Square Terminal" />',
      '<LinkCard title="PayPal Reader (Zettle)" />',
      '<LinkCard title="Mollie Terminal" />',
      '<LinkCard title="Mercado Pago Terminal" />',
      '<LinkCard title="Windcave Terminal" />',
      '<LinkCard title="PayArc Terminal" />',
      '<LinkCard title="Authorize.net Tap to Pay" />',
      '<LinkCard title="Email Invoice" />',
      '',
    ].join('\n');
    expect(findLeftoverProse(src, src)).toEqual(['Email Invoice']);
  });

  it('ignores identical Markdown table rows', () => {
    const rows = [
      '| US EIN | US EIN | EIN | 12-3456789 |',
      '| Canada GST/HST | Canada | GST/HST | 123456789RT0001 |',
      '| **AR CUIT** | Argentina | CUIT | 20-12345678-9 |',
    ].join('\n');
    const sep = '| --- | --- | --- | --- |';
    const source = `| Tax ID | Country | Code | Example |\n${sep}\n${rows}\n\nEnter the tax ID your customers give you at checkout.\n`;
    const translated = `| Steuernummer | Land | Code | Beispiel |\n${sep}\n${rows}\n\nGeben Sie die Steuernummer ein, die Ihre Kunden an der Kasse angeben.\n`;
    expect(findLeftoverProse(source, translated)).toHaveLength(0);
  });

  it('still flags a wholly untranslated prose table', () => {
    const table = [
      '| Step | What to do |',
      '| --- | --- |',
      '| Open the register | Tap the till to start a sale |',
      '| Add the products | Scan each item into the cart |',
      '| Take the payment | Choose a gateway and confirm |',
    ].join('\n');
    const source = `${table}\n\nFollow these steps at the start of every shift.\n`;
    const translated = `${table}\n\nFolgen Sie diesen Schritten zu Beginn jeder Schicht.\n`;
    expect(findLeftoverProse(source, translated).length).toBeGreaterThanOrEqual(3);
  });

  describe('multi-line MDX comment and export blocks', () => {
    const blocks = `{/*
  Structured data for this page only. Every value here must match the visible
  text below. When a price changes on this page, change it here too.
*/}
export const data = {
  name: 'Point of sale for your store',
  description: 'WCPOS is a point of sale for WooCommerce. It runs in a web browser.',
};
`;
    const english = ['The point of sale runs in any modern web browser.', 'Every sale is recorded as a WooCommerce order.', 'Receipts can be printed or emailed to the customer.'];
    const german = ['Die Kasse läuft in jedem modernen Webbrowser.', 'Jeder Verkauf wird als WooCommerce-Bestellung erfasst.', 'Belege können gedruckt oder per E-Mail an den Kunden gesendet werden.'];
    const doc = (paragraphs) => `---\ntitle: Example\n---\n\n${blocks}\n${paragraphs.join('\n\n')}\n`;

    it('ignores multi-line MDX comment and export blocks', () => {
      expect(findLeftoverProse(doc(english), doc(german))).toEqual([]);
    });

    it('still flags English left in normal paragraphs next to those blocks', () => {
      expect(findLeftoverProse(doc(english), doc(english))).toEqual(english);
    });
  });
});

describe('findMissingSections (stale detection)', () => {
  const en = [
    '---', 'title: Tax', '---', '',
    '## Display settings {#display-settings}', 'Body.', '',
    '## Troubleshooting {#troubleshooting}', 'Newly added section.', '',
    '### Tax is zero {#tax-is-zero}', 'More.', '',
  ].join('\n');

  it('flags anchors the source has but the translation lacks', () => {
    const stale = [
      '---', 'title: Impuestos', '---', '',
      '## Ajustes de visualización {#display-settings}', 'Cuerpo.', '',
    ].join('\n');
    expect(findMissingSections(en, stale).sort()).toEqual(['tax-is-zero', 'troubleshooting']);
  });

  it('returns nothing when the translation has every source anchor', () => {
    const fresh = [
      '## Ajustes {#display-settings}', '',
      '## Resolución {#troubleshooting}', '',
      '### Cero {#tax-is-zero}', '',
    ].join('\n');
    expect(findMissingSections(en, fresh)).toEqual([]);
  });

  it('does not flag a renamed anchor when no section was dropped (no net deficit)', () => {
    // EN `## F.A.Q. {#faq}` but the translated heading auto-slugs to {#f-a-q}.
    // Same number of headings → the section exists, it is not stale.
    const enFaq = ['## Intro {#intro}', '', '## F.A.Q. {#faq}', ''].join('\n');
    const trRenamed = ['## Introducción {#intro}', '', '## Preguntas {#f-a-q}', ''].join('\n');
    expect(findMissingSections(enFaq, trRenamed)).toEqual([]);
  });

  it('ignores extra anchors the translation adds (no false positive, no sweep loop)', () => {
    const extra = [
      '## Ajustes {#display-settings}', '',
      '## Resolución {#troubleshooting}', '',
      '### Cero {#tax-is-zero}', '',
      '## Encabezado traducido {#extra-local-anchor}', '',
    ].join('\n');
    expect(findMissingSections(en, extra)).toEqual([]);
  });

  it('does not count anchors inside code fences', () => {
    const source = ['## Real {#real}', '', '```', 'text {#fenced}', '```', ''].join('\n');
    expect([...headingAnchors(source)]).toEqual(['real']);
  });

  it('does not let inline Mustache examples mask a missing heading anchor', () => {
    const source = ['## Intro {#intro}', '', '## lines {#lines}', 'Line item details.', ''].join('\n');
    const translated = [
      '## Intro {#intro}', '',
      'Loop with `{{#lines}}...{{/lines}}`.',
      '',
    ].join('\n');

    expect(findMissingSections(source, translated)).toEqual(['lines']);
  });

  it('strips inline code inside a heading line before reading its anchor', () => {
    // A heading that documents the `{#foo}` syntax in inline code must still
    // yield only its own trailing anchor, not the bracketed example.
    const source = ['## The `{#foo}` placeholder {#placeholder-syntax}', ''].join('\n');
    expect([...headingAnchors(source)]).toEqual(['placeholder-syntax']);
  });

  it('returns nothing when the source has no anchors', () => {
    expect(findMissingSections('# Plain\n\nNo anchors here.', 'anything')).toEqual([]);
  });
});

describe('findMissingJsonKeys (sidebar/chrome JSON completeness)', () => {
  const en = JSON.stringify({
    'version.label': { message: '1.x' },
    'sidebar.sidebar.category.Getting Started': { message: 'Getting Started' },
    'sidebar.sidebar.category.Receipts': { message: 'Receipts' },
    'sidebar.sidebar.category.Hardware': { message: 'Hardware' },
  });

  it('returns the source keys missing from the translation', () => {
    const de = JSON.stringify({
      'version.label': { message: '1.x' },
      'sidebar.sidebar.category.Getting Started': { message: 'Erste Schritte' },
    });
    expect(findMissingJsonKeys(en, de).sort()).toEqual([
      'sidebar.sidebar.category.Hardware',
      'sidebar.sidebar.category.Receipts',
    ]);
  });

  it('treats an empty message as missing', () => {
    const de = JSON.stringify({
      'version.label': { message: '1.x' },
      'sidebar.sidebar.category.Getting Started': { message: 'Erste Schritte' },
      'sidebar.sidebar.category.Receipts': { message: '' },
      'sidebar.sidebar.category.Hardware': { message: 'Hardware-DE' },
    });
    expect(findMissingJsonKeys(en, de)).toEqual(['sidebar.sidebar.category.Receipts']);
  });

  it('returns nothing when every source key is present and non-empty', () => {
    const de = JSON.stringify({
      'version.label': { message: '1.x' },
      'sidebar.sidebar.category.Getting Started': { message: 'Erste Schritte' },
      'sidebar.sidebar.category.Receipts': { message: 'Belege' },
      'sidebar.sidebar.category.Hardware': { message: 'Hardware' },
    });
    expect(findMissingJsonKeys(en, de)).toEqual([]);
  });

  it('ignores extra keys the translation carries (source no longer has them)', () => {
    const de = JSON.stringify({
      'version.label': { message: '1.x' },
      'sidebar.sidebar.category.Getting Started': { message: 'Erste Schritte' },
      'sidebar.sidebar.category.Receipts': { message: 'Belege' },
      'sidebar.sidebar.category.Hardware': { message: 'Hardware' },
      'sidebar.sidebar.category.OldRemovedBucket': { message: 'Alt' },
    });
    expect(findMissingJsonKeys(en, de)).toEqual([]);
  });

  it('treats a whole missing/unparseable translation as every key missing', () => {
    expect(findMissingJsonKeys(en, 'not json').length).toBe(4);
  });
});

describe('isStub', () => {
  const longSource = 'A fairly long English source document. '.repeat(40); // > 600 chars

  it('flags a "coming soon" stub', () => {
    expect(isStub(longSource, '---\ntitle: x\n---\n\n敬请期待...\n', 'zh-CN')).toBe(true);
  });

  it('does not flag a full translation', () => {
    const full = 'Ein ziemlich langes deutsches Quelldokument. '.repeat(40);
    expect(isStub(longSource, full, 'de')).toBe(false);
  });

  it('ignores short source files (index/stub pages)', () => {
    expect(isStub('Tiny source.', '小', 'zh-CN')).toBe(false);
  });
});

describe('main', () => {
  it('allows dropped locales when the changed translation path was deleted', () => {
    const cwd = process.cwd();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'translation-check-'));
    const sourcePath = 'docs/foo.mdx';
    const deletedPath = 'i18n/de/docusaurus-plugin-content-docs/current/foo.mdx';
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      process.chdir(tmp);
      fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
      fs.writeFileSync(sourcePath, 'The Checkout Settings page controls payment gateways.\n');
      for (const locale of LOCALES.filter((l) => l !== 'de')) {
        const translatedPath = sourceToTranslatedPath(sourcePath, locale);
        fs.mkdirSync(path.dirname(translatedPath), { recursive: true });
        fs.writeFileSync(translatedPath, 'La pagina de ajustes controla las pasarelas de pago.\n');
      }

      expect(main([deletedPath])).toBe(0);
      expect(log.mock.calls.flat().join('\n')).toContain('Translation completeness OK');
      expect(error).not.toHaveBeenCalled();
    } finally {
      process.chdir(cwd);
      log.mockRestore();
      error.mockRestore();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('reports dropped locales when the missing path was not deleted in this change', () => {
    const cwd = process.cwd();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'translation-check-'));
    const sourcePath = 'docs/foo.mdx';
    const presentPath = 'i18n/es/docusaurus-plugin-content-docs/current/foo.mdx';
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      process.chdir(tmp);
      fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
      fs.mkdirSync(path.dirname(presentPath), { recursive: true });
      fs.writeFileSync(sourcePath, 'The Checkout Settings page controls payment gateways.\n');
      fs.writeFileSync(presentPath, 'La pagina de ajustes controla las pasarelas de pago.\n');

      expect(main([presentPath])).toBe(1);
      expect(error.mock.calls.flat().join('\n')).toContain('missing/stub in:');
    } finally {
      process.chdir(cwd);
      log.mockRestore();
      error.mockRestore();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('fails a changed translation whose bold renders literally, naming the line', () => {
    const cwd = process.cwd();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'translation-check-'));
    const sourcePath = 'docs/foo.mdx';
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      process.chdir(tmp);
      fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
      fs.writeFileSync(sourcePath, '# Payments\n\nThe Checkout Settings page controls payment gateways.\n\n**Cash.** Count the drawer at close.\n');
      for (const locale of LOCALES) {
        const translatedPath = sourceToTranslatedPath(sourcePath, locale);
        fs.mkdirSync(path.dirname(translatedPath), { recursive: true });
        fs.writeFileSync(translatedPath, '# 付款\n\n结账设置页面控制支付网关。\n\n**现金。** 打烊时清点钱箱。\n');
      }
      const brokenPath = sourceToTranslatedPath(sourcePath, 'zh-CN');
      fs.writeFileSync(brokenPath, '# 付款\n\n结账设置页面控制支付网关。\n\n**现金。**打烊时清点钱箱。\n');

      expect(main([brokenPath])).toBe(1);
      const output = error.mock.calls.flat().join('\n');
      expect(output).toContain('renders wrong (literal_emphasis): literal **, __ or * at line 5');
      expect(output).not.toContain('line 5, 5');
    } finally {
      process.chdir(cwd);
      log.mockRestore();
      error.mockRestore();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('fails a changed translation whose bold covers the wrong words, naming the line', () => {
    const cwd = process.cwd();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'translation-check-'));
    const sourcePath = 'docs/foo.mdx';
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      process.chdir(tmp);
      fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
      fs.writeFileSync(sourcePath, '# Payments\n\nThe Checkout Settings page controls payment gateways.\n\nScan **"A"** or **"B"** codes.\n');
      for (const locale of LOCALES) {
        const translatedPath = sourceToTranslatedPath(sourcePath, locale);
        fs.mkdirSync(path.dirname(translatedPath), { recursive: true });
        fs.writeFileSync(translatedPath, '# 付款\n\n结账设置页面控制支付网关。\n\n扫描 **「A」** 或 **「B」** 条码。\n');
      }
      const brokenPath = sourceToTranslatedPath(sourcePath, 'zh-CN');
      fs.writeFileSync(brokenPath, '# 付款\n\n结账设置页面控制支付网关。\n\n扫描 **「A」**或**「B」** 条码。\n');

      expect(main([brokenPath])).toBe(1);
      const output = error.mock.calls.flat().join('\n');
      expect(output).toContain('renders wrong (misplaced_emphasis): bold or italics on the wrong words at line 5');
      expect(output).not.toContain('literal_emphasis');
    } finally {
      process.chdir(cwd);
      log.mockRestore();
      error.mockRestore();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('fails a changed translation whose italics show a literal _, naming the line', () => {
    const cwd = process.cwd();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'translation-check-'));
    const sourcePath = 'docs/foo.mdx';
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      process.chdir(tmp);
      fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
      fs.writeFileSync(sourcePath, '# Payments\n\nThe Checkout Settings page controls payment gateways.\n\nThe _PHP side_ is here.\n');
      for (const locale of LOCALES) {
        const translatedPath = sourceToTranslatedPath(sourcePath, locale);
        fs.mkdirSync(path.dirname(translatedPath), { recursive: true });
        fs.writeFileSync(translatedPath, '# 付款\n\n结账设置页面控制支付网关。\n\n*PHP 端*在这里。\n');
      }
      const brokenPath = sourceToTranslatedPath(sourcePath, 'zh-CN');
      fs.writeFileSync(brokenPath, '# 付款\n\n结账设置页面控制支付网关。\n\n_PHP 端_在这里。\n');

      expect(main([brokenPath])).toBe(1);
      const output = error.mock.calls.flat().join('\n');
      expect(output).toContain('renders wrong (literal_emphasis): literal **, __, * or _ at line 5');
      expect(output).not.toContain('misplaced_emphasis');
    } finally {
      process.chdir(cwd);
      log.mockRestore();
      error.mockRestore();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('listIncompleteSources (self-healing sweep input)', () => {
  const source = 'versioned_docs/version-1.x/support/translations.mdx';

  it('flags a source missing in at least one locale', () => {
    const present = new Set([
      source,
      sourceToTranslatedPath(source, 'de'),
      sourceToTranslatedPath(source, 'es'),
      // nl (and the other locales) intentionally absent — the nl-backlog case
    ]);
    const result = listIncompleteSources({
      sources: [source],
      existsSync: (p) => present.has(p),
      readFile: () => 'x'.repeat(50),
    });
    expect(result.map((r) => r.source)).toContain(source);
    expect(result[0].gaps).toContain('nl');
  });

  it('does not flag a source translated in every locale', () => {
    const present = new Set([source, ...LOCALES.map((l) => sourceToTranslatedPath(source, l))]);
    const result = listIncompleteSources({
      sources: [source],
      existsSync: (p) => present.has(p),
      readFile: () => 'x'.repeat(50),
    });
    expect(result).toEqual([]);
  });

  it('flags a stubbed translation as a gap', () => {
    const present = new Set([source, ...LOCALES.map((l) => sourceToTranslatedPath(source, l))]);
    const longSource = 'A'.repeat(2000);
    const result = listIncompleteSources({
      sources: [source],
      existsSync: (p) => present.has(p),
      // every translation is a tiny stub relative to a long source
      readFile: (p) => (p === source ? longSource : 'short'),
    });
    expect(result.map((r) => r.source)).toContain(source);
    expect(result[0].gaps.some((g) => g.includes('(stub)'))).toBe(true);
  });

  it('flags a stale translation (missing a section the source has) as a gap', () => {
    const present = new Set([source, ...LOCALES.map((l) => sourceToTranslatedPath(source, l))]);
    const enSource = [
      '## Uno {#one}', 'x'.repeat(400), '', '## Dos {#two}', 'y'.repeat(400), '',
    ].join('\n');
    // de is a faithful but stale translation missing the {#two} section; the rest are current.
    const stale = ['## Uno {#one}', 'x'.repeat(400), ''].join('\n');
    const result = listIncompleteSources({
      sources: [source],
      existsSync: (p) => present.has(p),
      readFile: (p) =>
        p === source ? enSource : p === sourceToTranslatedPath(source, 'de') ? stale : enSource,
    });
    expect(result.map((r) => r.source)).toContain(source);
    expect(result[0].gaps).toContain('de (stale)');
  });
});


describe('buildTranslationAudit', () => {
  const source = 'versioned_docs/version-1.x/foo.mdx';

  it('returns locale-scoped repair targets for missing, stub, and English leftovers', () => {
    const files = new Map();
    files.set(source, 'The Checkout Settings page controls payment gateways.\n\nEach gateway can be enabled or disabled for the POS.\n\nCash Gateway remains enabled.\n'.repeat(20));
    files.set(sourceToTranslatedPath(source, 'es'), 'La página de ajustes controla las pasarelas de pago.\n'.repeat(20));
    files.set(sourceToTranslatedPath(source, 'de'), 'The Checkout Settings page controls payment gateways.\n\nEach gateway can be enabled or disabled for the POS.\n\nCash Gateway remains enabled.\n'.repeat(20));
    files.set(sourceToTranslatedPath(source, 'ja'), '短い');

    const audit = buildTranslationAudit({
      sources: [source],
      locales: ['es', 'de', 'nl', 'ja'],
      existsSync: (p) => files.has(p),
      readFile: (p) => files.get(p),
    });

    expect(audit).toEqual([
      {
        source,
        locales: {
          de: ['english_prose'],
          nl: ['missing'],
          ja: ['stub'],
        },
      },
    ]);
  });

  it('reports a stale translation (missing a source section) as a repair target', () => {
    const files = new Map();
    const enSource = [
      '## Intro {#intro}', 'A'.repeat(400), '',
      '## Troubleshooting {#troubleshooting}', 'B'.repeat(400), '',
    ].join('\n');
    files.set(source, enSource);
    // es is current; de is a faithful translation of an older revision missing {#troubleshooting}.
    files.set(sourceToTranslatedPath(source, 'es'), enSource);
    files.set(sourceToTranslatedPath(source, 'de'), ['## Einführung {#intro}', 'A'.repeat(400), ''].join('\n'));

    const audit = buildTranslationAudit({
      sources: [source],
      locales: ['es', 'de'],
      existsSync: (p) => files.has(p),
      readFile: (p) => files.get(p),
    });

    expect(audit).toEqual([{ source, locales: { de: ['stale'] } }]);
  });

  it('reports an existing-but-incomplete JSON (missing source keys) as a repair target', () => {
    const source = 'i18n/en/docusaurus-plugin-content-docs/version-1.x.json';
    const en = JSON.stringify({
      'sidebar.sidebar.category.Getting Started': { message: 'Getting Started' },
      'sidebar.sidebar.category.Receipts': { message: 'Receipts' }, // new bucket
    });
    // de exists but predates the restructure — has the old key, missing {Receipts}.
    const de = JSON.stringify({
      'sidebar.sidebar.category.Getting Started': { message: 'Erste Schritte' },
    });
    const files = new Map([
      [source, en],
      ['i18n/de/docusaurus-plugin-content-docs/version-1.x.json', de],
    ]);
    const audit = buildTranslationAudit({
      sources: [],
      jsonSources: [source],
      locales: ['de'],
      existsSync: (p) => files.has(p),
      readFile: (p) => files.get(p),
    });
    expect(audit).toEqual([{ source, locales: { de: ['incomplete_json'] } }]);
  });

  it('does not flag a JSON that has every source key translated', () => {
    const source = 'i18n/en/docusaurus-plugin-content-docs/version-1.x.json';
    const en = JSON.stringify({ 'sidebar.sidebar.category.Receipts': { message: 'Receipts' } });
    const de = JSON.stringify({ 'sidebar.sidebar.category.Receipts': { message: 'Belege' } });
    const files = new Map([
      [source, en],
      ['i18n/de/docusaurus-plugin-content-docs/version-1.x.json', de],
    ]);
    const audit = buildTranslationAudit({
      sources: [],
      jsonSources: [source],
      locales: ['de'],
      existsSync: (p) => files.has(p),
      readFile: (p) => files.get(p),
    });
    expect(audit).toEqual([]);
  });

  it('reports missing JSON chrome files as repair targets', () => {
    const audit = buildTranslationAudit({
      sources: [],
      jsonSources: ['i18n/en/docusaurus-theme-classic/navbar.json'],
      locales: ['es', 'nl'],
      existsSync: (p) => p === 'i18n/en/docusaurus-theme-classic/navbar.json' || p === 'i18n/es/docusaurus-theme-classic/navbar.json',
      readFile: () => '{}',
    });

    expect(audit).toEqual([
      {
        source: 'i18n/en/docusaurus-theme-classic/navbar.json',
        locales: {
          nl: ['missing_json'],
        },
      },
    ]);
  });

  it('does not report allowlisted JSX prop values as English prose leaks', () => {
    const files = new Map();
    files.set(
      source,
      '<Button label="iOS (TestFlight)" />\n<Button label="Android (Beta)" />\n<Button label="Mac (Intel)" />\n<Button label="Mac (Apple Silicon)" />\n',
    );
    files.set(sourceToTranslatedPath(source, 'es'), files.get(source));

    const audit = buildTranslationAudit({
      sources: [source],
      locales: ['es'],
      existsSync: (p) => files.has(p),
      readFile: (p) => files.get(p),
    });

    expect(audit).toEqual([]);
  });

  it('drops sources matched by excludeSource (e.g. the deprecated version)', () => {
    const keep = 'versioned_docs/version-1.x/foo.mdx';
    const drop = 'versioned_docs/version-0.4.x/foo.mdx';
    const present = new Set([keep, drop]); // both missing in nl
    const audit = buildTranslationAudit({
      sources: [keep, drop],
      locales: ['nl'],
      existsSync: (p) => present.has(p),
      readFile: () => 'body',
      excludeSource: (s) => /version-0\.4\.x\//.test(s),
    });
    expect(audit.map((e) => e.source)).toEqual([keep]);
  });

  it('deprioritizes legacy-scheme error pages but not new-scheme registry pages', () => {
    const deprioritizeRe = new RegExp(AUDIT_DEPRIORITIZE_DEFAULT);
    expect(deprioritizeRe.test('versioned_docs/version-1.x/error-codes/API01001.mdx')).toBe(true);
    expect(deprioritizeRe.test('versioned_docs/version-1.x/error-codes/DB02004.mdx')).toBe(true);
    expect(deprioritizeRe.test('versioned_docs/version-1.x/error-codes/SYNC101.mdx')).toBe(false);
    expect(deprioritizeRe.test('versioned_docs/version-1.x/error-codes/index.mdx')).toBe(false);
    expect(deprioritizeRe.test('versioned_docs/version-1.x/coupons/index.mdx')).toBe(false);
  });

  it('orders deprioritized sources after content while keeping each group alphabetical', () => {
    const sources = [
      'versioned_docs/version-1.x/error-codes/API01001.mdx',
      'versioned_docs/version-1.x/coupons/index.mdx',
      'versioned_docs/version-1.x/settings/index.mdx',
    ];
    const present = new Set(sources); // each missing in nl
    const audit = buildTranslationAudit({
      sources,
      locales: ['nl'],
      existsSync: (p) => present.has(p),
      readFile: () => 'body',
      priority: (s) => (/\/error-codes\//.test(s) ? 1 : 0),
    });
    expect(audit.map((e) => e.source)).toEqual([
      'versioned_docs/version-1.x/coupons/index.mdx',
      'versioned_docs/version-1.x/settings/index.mdx',
      'versioned_docs/version-1.x/error-codes/API01001.mdx', // deprioritized → last
    ]);
  });

  it('repairs looks-broken pages before missing, and missing before stale', () => {
    // Alphabetically the order would be a-missing, b-stale, c-props; severity
    // ordering must flip it so the page that renders raw English comes first.
    const propsSrc = 'versioned_docs/version-1.x/c-props.mdx';
    const missingSrc = 'versioned_docs/version-1.x/a-missing.mdx';
    const staleSrc = 'versioned_docs/version-1.x/b-stale.mdx';
    const files = new Map();
    // c-props: body translated, but the question prop is left in English → untranslated_props (rank 0)
    files.set(propsSrc, '<AccordionItem question="How do I add a store?">\nThe checkout settings page controls the gateways.\n');
    files.set(sourceToTranslatedPath(propsSrc, 'es'), '<AccordionItem question="How do I add a store?">\nLa pagina de ajustes controla las pasarelas.\n');
    // b-stale: the es translation is missing the {#setup} section → stale (rank 2)
    files.set(staleSrc, '## Intro {#intro}\nBody.\n\n## Setup {#setup}\nMore body.\n');
    files.set(sourceToTranslatedPath(staleSrc, 'es'), '## Introduccion {#intro}\nCuerpo.\n');
    // a-missing: the es translation is absent → missing (rank 1)
    files.set(missingSrc, 'The checkout settings page controls the gateways.\n');

    const audit = buildTranslationAudit({
      sources: [missingSrc, staleSrc, propsSrc], // intentionally unsorted
      locales: ['es'],
      existsSync: (p) => files.has(p),
      readFile: (p) => files.get(p),
    });

    expect(audit.map((e) => e.source)).toEqual([propsSrc, missingSrc, staleSrc]);
  });

  it('auditSeverityRank ranks looks-broken < not-translated < drift', () => {
    expect(auditSeverityRank({ source: 'x', locales: { de: ['untranslated_props'] } })).toBe(0);
    expect(auditSeverityRank({ source: 'x', locales: { de: ['english_prose'] } })).toBe(0);
    expect(auditSeverityRank({ source: 'x', locales: { de: ['missing'] } })).toBe(1);
    expect(auditSeverityRank({ source: 'x', locales: { de: ['stub'] } })).toBe(1);
    expect(auditSeverityRank({ source: 'x', locales: { de: ['stale'] } })).toBe(2);
    // worst reason across all locales wins
    expect(
      auditSeverityRank({ source: 'x', locales: { de: ['stale'], nl: ['untranslated_props'] } })
    ).toBe(0);
  });
});
