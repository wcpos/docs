/* global describe, it, expect */
const sidebars = require('../../versioned_sidebars/version-1.x-sidebars.json');
const versions = require('../../versions.json');

describe('versioned error-code sidebar', () => {
  it('lists SYNC331 in the SYNC category', () => {
    const help = sidebars.sidebar.find(
      ({ label }) => label === 'Help & Troubleshooting'
    );
    const errorCodes = help.items.find(
      ({ label }) => label === 'Error codes (1.10+)'
    );
    const sync = errorCodes.items.find(({ label }) => label === 'SYNC');

    expect(sync.items).toContain('error-codes/SYNC331');
  });
});

describe('generated section pages', () => {
  const walk = (items, parent = '') =>
    items.flatMap(({ label, link: { type, description } = {}, items = [] }) => [
      ...(type === 'generated-index' ? [[parent + label, description]] : []),
      ...walk(items, `${parent}${label} > `),
    ]);
  const pages = (ver) =>
    walk(
      Object.values(
        require(`../../versioned_sidebars/version-${ver}-sidebars.json`)
      ).flat()
    );
  const isBlank = (text) => typeof text !== 'string' || !text.trim();
  // 0.4.x is no longer built.
  it.each(versions.filter((version) => version !== '0.4.x'))(
    'gives every generated section page in %s a description',
    (version) => {
      const missing = pages(version).filter(([, text]) => isBlank(text));
      expect(missing.map(([path]) => path)).toEqual([]);
    }
  );
  it("keeps the URL codemod's copy of the 2.x sidebar in step", () => {
    expect(require('../url-structure/version-2.x-sidebars.json')).toEqual(
      require('../../versioned_sidebars/version-2.x-sidebars.json')
    );
  });
});
