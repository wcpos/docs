const fs = require('fs');
const path = require('path');
const { themes } = require('prism-react-renderer');

const cssPath = path.resolve(__dirname, '../../src/css/custom.css');

// Body of the first rule whose whole selector is `selector`, or undefined.
function ruleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`))?.[1];
}

// WCAG 2 relative luminance of a six-digit hex colour.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

describe('linked code in dark mode', () => {
  it('has a contrast of at least 4.5:1 on the code background', () => {
    const css = fs.readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const darkBlock = ruleBody(css, "html[data-theme='dark']");
    const vars = Object.fromEntries(
      [...darkBlock.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])
    );

    // Without its own rule, linked code inherits the link colour (Infima's `a code`).
    const rule = ruleBody(css, "html[data-theme='dark'] .markdown a code");
    const colorVar = rule?.match(/(?:^|[;\s])color\s*:\s*var\((--[\w-]+)\)/)?.[1] ?? '--ifm-link-color';

    expect(contrast(vars[colorVar], vars['--ifm-code-background'])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('syntax colours in dark code blocks', () => {
  it.each([
    "html[data-theme='dark'] .prism-code .token.comment",
    "html[data-theme='dark'] .prism-code .token:is([class='token tag'], .property)",
  ])('%s has a contrast of at least 4.5:1 on the block background', (selector) => {
    const css = fs.readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const color = ruleBody(css, selector)?.match(/(?:^|[;\s])color\s*:\s*(#[\da-f]{6})\b/i)?.[1];

    // #282c34 below is this background as hex.
    expect(themes.oneDark.plain.backgroundColor).toBe('hsl(220, 13%, 18%)');
    expect(color).toBeDefined();
    expect(contrast(color, '#282c34')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('syntax colours in light code blocks', () => {
  it.each([
    '.token.comment',
    '.token:is(.string, .attr-value):where(:not(.punctuation))',
    '.token.attr-name',
    '.token.function',
    '.token:is(.number, .boolean, .constant, .property, .variable)',
  ])('%s has a contrast of at least 4.5:1 on the block background', (selector) => {
    const css = fs.readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = ruleBody(css, `html:not([data-theme='dark']) .prism-code ${selector}`);
    const color = rule?.match(/(?:^|[;\s])color\s*:\s*(#[\da-f]{6})\b/i)?.[1];
    expect(color).toBeDefined();
    expect(contrast(color, themes.github.plain.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });
});
