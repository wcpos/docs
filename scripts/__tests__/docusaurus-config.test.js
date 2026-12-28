const { createRequire } = require('module');
const config = require('../../docusaurus.config.js');
// The sitemap plugin's own matcher. It is not a direct dependency, so resolve it through core.
const { createMatcher } = createRequire(require.resolve('@docusaurus/core/package.json'))('@docusaurus/utils');

describe('git-backed sitemap freshness', () => {
  const preset = config.presets.find(
    ([name]) => name === '@docusaurus/preset-classic'
  )[1];

  it('uses the eager VCS preset', () => {
    expect(config.future.experimental_vcs).toBe('default-v2');
  });

  it('provides last-update times for sitemap dates', () => {
    expect(preset.docs.showLastUpdateTime).toBe(true);
    expect(preset.sitemap.lastmod).toBe('date');
    // 1.x stays indexed at /1.x for merchants who cannot upgrade yet.
    expect(preset.sitemap.ignorePatterns || []).not.toContain('/1.x/**');
  });

  it.each(config.i18n.locales)('in %s, leaves out the search page and keeps the docs pages', (locale) => {
    const ignored = createMatcher(preset.sitemap.ignorePatterns || []);
    const prefix = locale === config.i18n.defaultLocale ? '' : `/${locale}`;
    expect(ignored(`${prefix}/search`)).toBe(true);
    for (const route of [
      '/sell/find-products/search-products',
      '/developers/search-matching',
      '/releases/previous-versions',
    ]) {
      expect(ignored(`${prefix}${route}`), `${prefix}${route}`).toBe(false);
    }
  });
});

describe('Docusaurus Faster build', () => {
  it('turns on every Faster feature except the persistent rspack cache', () => {
    expect(config.future.faster).toEqual({
      swcJsLoader: true,
      swcJsMinimizer: true,
      swcHtmlMinimizer: true,
      lightningCssMinimizer: true,
      mdxCrossCompilerCache: true,
      rspackBundler: true,
      rspackPersistentCache: false,
      ssgWorkerThreads: true,
      gitEagerVcs: false,
    });
  });

  it('turns on only the v4 flag that SSG worker threads need', () => {
    expect(config.future.v4).toEqual({ removeLegacyPostBuildHeadAttribute: true });
  });

  it('pins @docusaurus/faster to the @docusaurus/core version', () => {
    const pkg = require('../../package.json');
    expect(pkg.dependencies['@docusaurus/faster']).toBe(
      pkg.dependencies['@docusaurus/core']
    );
    expect(pkg.dependencies['@docusaurus/faster']).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('docusaurus locale configuration', () => {
  it('labels the English locale as English in the language menu', () => {
    expect(config.i18n.localeConfigs.en.label).toBe('English');
  });

  it('includes Dutch as a supported locale with a native label', () => {
    expect(config.i18n.locales).toContain('nl');
    expect(config.i18n.localeConfigs.nl.label).toBe('Nederlands');
  });

  it('pins each locale to the baseUrl inferred by an all-locales build', () => {
    for (const locale of config.i18n.locales) {
      expect(config.i18n.localeConfigs[locale].baseUrl).toBe(
        locale === config.i18n.defaultLocale ? '/' : `/${locale}/`
      );
    }
  });

  it('configures exactly the supported locales', () => {
    expect(Object.keys(config.i18n.localeConfigs).sort()).toEqual(
      [...config.i18n.locales].sort()
    );
  });

  it('preserves the English language and path and Arabic direction', () => {
    expect(config.i18n.localeConfigs.en).toMatchObject({
      htmlLang: 'en-GB',
      path: 'en',
    });
    expect(config.i18n.localeConfigs.ar.direction).toBe('rtl');
  });
});

describe('docusaurus frontmatter parsing', () => {
  it('canonicalizes unquoted description colons before parsing', async () => {
    const parsed = await config.markdown.parseFrontMatter({
      fileContent: `---
title: Descuentos del carrito
description: Aplica descuentos en la caja de WCPOS: descuentos rápidos.
---

Contenido`,
      defaultParseFrontMatter: ({ fileContent }) => {
        expect(fileContent).toContain(
          'description: "Aplica descuentos en la caja de WCPOS: descuentos rápidos."'
        );

        return {
          frontMatter: {
            description:
              'Aplica descuentos en la caja de WCPOS: descuentos rápidos.',
          },
          content: 'Contenido',
        };
      },
    });

    expect(parsed.frontMatter.description).toBe(
      'Aplica descuentos en la caja de WCPOS: descuentos rápidos.'
    );
  });
});

describe('robots.txt sitemap declarations', () => {
  const fs = require('fs');
  const path = require('path');

  const robots = fs.readFileSync(
    path.join(__dirname, '../../static/robots.txt'),
    'utf8'
  );

  const declared = robots
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.toLowerCase().startsWith('sitemap:'))
    .map((line) => line.slice('sitemap:'.length).trim());

  // Docusaurus emits one sitemap per built locale: the default locale's at the
  // site root, every other locale's under its own prefix.
  const expected = config.i18n.locales.map((locale) =>
    locale === config.i18n.defaultLocale
      ? `${config.url}${config.baseUrl}sitemap.xml`
      : `${config.url}${config.baseUrl}${locale}/sitemap.xml`
  );

  it('declares a sitemap for every configured locale', () => {
    expect([...declared].sort()).toEqual([...expected].sort());
  });

  it('declares each sitemap exactly once', () => {
    expect(declared.length).toBe(new Set(declared).size);
  });
});

describe('published versions are translated for every locale', () => {
  const fs = require('fs');
  const path = require('path');

  // A locale with no translation for a published version does not fail the
  // build: Docusaurus serves the English body inside the localized shell, under
  // hreflang-tagged URLs, and the per-file completeness gate cannot see a gap
  // that has no translated files at all. This was the gate for the launch flip;
  // Paul's ruling exempts 2.x until docs#589 (see UNTRANSLATED_AT_LAUNCH).
  // 0.5 catches a wholesale gap while tolerating an old version's partial
  // coverage (0.4.x nl is at 23 of 35 pages); per-file drops are
  // check-translation-completeness.js's job.
  const MIN_LOCALE_COVERAGE = 0.5;
  // Versions published untranslated on purpose. Each entry needs a ruling.
  // 2.x: Paul, 2026-11-07 ("yes A", wcpos/roadmap#543): the launch flip ships
  // 2.x in English; locales fall back to English page by page and docs#589
  // translates 2.x after GA. Delete this entry in the PR that merges docs#589.
  const UNTRANSLATED_AT_LAUNCH = ['2.x'];

  const root = path.join(__dirname, '../..');
  const docsOptions = config.presets.find(
    ([name]) => name === '@docusaurus/preset-classic'
  )[1].docs;
  const locales = config.i18n.locales.filter(
    (locale) => locale !== config.i18n.defaultLocale
  );

  // Relative paths of every page under dir. Only translations whose path is also
  // a source page count, so orphaned files left by a deleted source can't mask a gap.
  const listPages = (dir, prefix = '') => {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const rel = path.join(prefix, entry.name);
      if (entry.isDirectory()) return listPages(path.join(dir, entry.name), rel);
      return /\.mdx?$/.test(entry.name) ? [rel] : [];
    });
  };

  it('only exempts published versions', () => {
    for (const version of UNTRANSLATED_AT_LAUNCH) {
      expect(docsOptions.onlyIncludeVersions).toContain(version);
    }
    expect(UNTRANSLATED_AT_LAUNCH).not.toContain('1.x');
  });

  for (const version of docsOptions.onlyIncludeVersions) {
    const sourcePages = new Set(
      listPages(path.join(root, 'versioned_docs', `version-${version}`))
    );

    (UNTRANSLATED_AT_LAUNCH.includes(version) ? it.skip : it).each(locales)(`${version} is translated for %s`, (locale) => {
      const translatedPages = listPages(
        path.join(root, 'i18n', locale, 'docusaurus-plugin-content-docs', `version-${version}`)
      ).filter((page) => sourcePages.has(page)).length;
      expect(translatedPages / sourcePages.size).toBeGreaterThanOrEqual(MIN_LOCALE_COVERAGE);
    });
  }
});

describe('default social card', () => {
  const fs = require('fs');
  const path = require('path');

  it('points themeConfig.image at a 1200x630 PNG in static/', () => {
    expect(config.themeConfig.image).toBe('img/social-card.png');
    const png = fs.readFileSync(
      path.join(__dirname, '../../static', config.themeConfig.image)
    );
    // PNG signature, then the IHDR width and height (big-endian at bytes 16 and 20).
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });
});

describe('root icons', () => {
  const fs = require('fs');
  const path = require('path');

  it('advertises the root apple-touch-icon in headTags', () => {
    expect(config.headTags).toContainEqual({
      tagName: 'link',
      attributes: { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
    });
  });

  it('provides a 180x180 PNG at the root apple-touch-icon path', () => {
    const png = fs.readFileSync(path.join(__dirname, '../../static', 'apple-touch-icon.png'));
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(180);
    expect(png.readUInt32BE(20)).toBe(180);
  });

  it('provides a root favicon identical to img/favicon.ico', () => {
    const faviconPath = path.join(__dirname, '../../static', 'favicon.ico');
    expect(fs.existsSync(faviconPath)).toBe(true);
    const favicon = fs.readFileSync(faviconPath);
    const original = fs.readFileSync(path.join(__dirname, '../../static', 'img/favicon.ico'));
    expect(favicon.equals(original)).toBe(true);
  });
});
