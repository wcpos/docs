const fs = require('fs');
const path = require('path');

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
