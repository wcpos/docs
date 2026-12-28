import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import config from '../../docusaurus.config.js';
import indexnow from '../indexnow-ping.js';
import completeness from '../check-translation-completeness.js';
import middleware from '../../middleware.js';

// The 2.x launch flip: 2.x at the root, 1.x at /1.x, 0.4.x unbuilt. Every route
// is computed from versioned_docs, so a page added to 1.x only, or a redirect
// that would swallow a live page, fails here rather than on the public site.

const root = path.join(__dirname, '../..');
const { readSlug } = indexnow;
const { AUDIT_EXCLUDE_DEFAULT } = completeness;
const { redirects } = JSON.parse(
  fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')
);
const applyMap = JSON.parse(
  fs.readFileSync(path.join(root, 'scripts/url-structure/apply-map.json'), 'utf8')
);
const b3Map = JSON.parse(
  fs.readFileSync(path.join(root, 'scripts/url-structure/history/b3-apply-map.json'), 'utf8')
);
// r3 moved some post-#873 routes again; `final` follows that one step.
const r3Route = Object.fromEntries([...applyMap.docs, ...applyMap.categories].map(({ oldRoute, newRoute }) => [oldRoute, newRoute]));
const final = (route) => { const [p, h] = route.split('#'); const f = r3Route[p] ?? p; return h ? `${f}#${h}` : f; };
const { defaultLocale, locales } = config.i18n;

/** Doc routes ("/", "/pos/cart") of a version, the way Docusaurus derives them. */
function routesOf(version) {
  const base = path.join(root, 'versioned_docs', `version-${version}`);
  const routes = new Set();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('_')) continue; // partials are not pages
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.mdx?$/.test(entry.name)) continue;
      const docPath = path
        .relative(base, full)
        .split(path.sep)
        .join('/')
        .replace(/\.mdx?$/, '');
      const docDir =
        path.posix.dirname(docPath) === '.' ? '' : path.posix.dirname(docPath);
      const slug = readSlug(fs.readFileSync(full, 'utf8'));
      let route;
      if (slug)
        route = slug.startsWith('/')
          ? slug
          : path.posix.join('/', docDir, slug);
      else if (path.posix.basename(docPath) === 'index') route = `/${docDir}`;
      else route = `/${docPath}`;
      routes.add(route.replace(/\/+$/, '') || '/');
    }
  };
  walk(base);
  return routes;
}

/** The public path of a route in a locale, optionally under a version prefix. */
function served(route, locale, prefix = '') {
  const localePrefix = locale === defaultLocale ? '' : `/${locale}`;
  return `${localePrefix}${prefix}${route === '/' ? '' : route}` || '/';
}

/**
 * Compile the subset of Vercel's path-to-regexp syntax that vercel.json uses:
 * literal segments, `:name`, `:name(pattern)` and a trailing `/:name*`. Anything
 * else throws, so a new construct cannot silently match nothing. Vercel matches
 * case-insensitively, so this does too.
 */
function compileSource(source) {
  let re = '';
  const names = [];
  let i = 0;
  while (i < source.length) {
    if (source[i] === ':') {
      const name = /^:([A-Za-z_]\w*)/.exec(source.slice(i))[1];
      i += name.length + 1;
      let pattern = '[^/]+';
      if (source[i] === '(') {
        let depth = 0;
        let j = i;
        for (; j < source.length; j++) {
          if (source[j] === '\\') j++;
          else if (source[j] === '(') depth++;
          else if (source[j] === ')' && --depth === 0) break;
        }
        pattern = source.slice(i + 1, j);
        i = j + 1;
      }
      names.push(name);
      if (source[i] === '*') {
        if (!re.endsWith('\\/') || i !== source.length - 1)
          throw new Error(`unsupported: ${source}`);
        re = `${re.slice(0, -2)}(?:\\/(.*))?`;
        i++;
      } else {
        re += `(${pattern})`;
      }
    } else if (/[()?+*{}]/.test(source[i])) {
      throw new Error(`unsupported construct in ${source}`);
    } else {
      re += source[i].replace(/[.\\^$|[\]/]/g, '\\$&');
      i++;
    }
  }
  return { regex: new RegExp(`^${re}\\/?$`, 'i'), names };
}

const compiled = redirects.map((rule) => ({
  ...rule,
  ...compileSource(rule.source),
}));

/** The first redirect Vercel would apply to a path, with its resolved destination. */
function redirectFor(pathname) {
  for (const rule of compiled) {
    const match = rule.regex.exec(pathname);
    if (!match) continue;
    const destination = rule.names.reduce(
      (dest, name, index) =>
        dest.replace(new RegExp(`:${name}\\*?(?=/|$)`), match[index + 1] || ''),
      rule.destination
    );
    return {
      source: rule.source,
      destination: destination.replace(/\/+$/, '') || '/',
    };
  }
  return null;
}

const routes2 = routesOf('2.x');
const routes1 = routesOf('1.x');
const movedFrom = new Set(
  [...b3Map.docs, ...b3Map.categories, ...b3Map.removedCategories,
    ...applyMap.docs, ...applyMap.categories, ...applyMap.removedCategories].map(
    ({ oldRoute }) => oldRoute
  )
);
const oneOnly = [...routes1]
  .filter((route) => !routes2.has(route) && !movedFrom.has(route))
  .sort();

describe('the launch flip config', () => {
  it('serves 2.x at the root and 1.x beside it, and no longer builds 0.4.x', () => {
    const docs = config.presets.find(
      ([name]) => name === '@docusaurus/preset-classic'
    )[1].docs;
    expect(docs.lastVersion).toBe('2.x');
    expect(docs.onlyIncludeVersions).toEqual(['2.x', '1.x']);
    expect(((docs.versions || {})['1.x'] || {}).noIndex).toBeFalsy();
  });

  it('has 1.x-only pages to redirect (the legacy error codes, at least)', () => {
    expect(oneOnly).toContain('/error-codes/API01001');
  });
});

describe('root URLs of 1.x-only pages redirect to /1.x', () => {
  it.each(locales)('in %s, each lands on the same built 1.x page', (locale) => {
    const built1 = new Set(
      [...routes1].map((route) => served(route, locale, '/1.x'))
    );
    for (const route of oneOnly) {
      const from = served(route, locale);
      const hit = redirectFor(from);
      expect(hit, `${from} has no redirect`).not.toBeNull();
      expect(hit.destination, from).toBe(served(route, locale, '/1.x'));
      expect(
        built1.has(hit.destination),
        `${hit.destination} is not built`
      ).toBe(true);
    }
  });
});

describe('root URLs of moved 2.x pages redirect to their new path', () => {
  it.each(locales)('in %s, each lands on its new 2.x path', (locale) => {
    for (const { oldRoute, newRoute } of [...b3Map.docs, ...applyMap.docs]) {
      if (oldRoute === '/' || routes2.has(oldRoute)) continue;
      const from = served(oldRoute, locale);
      const hit = redirectFor(from);
      expect(hit, `${from} has no redirect`).not.toBeNull();
      expect(hit.destination, from).toBe(served(final(newRoute), locale));
      expect(routes2.has(final(newRoute)), `${final(newRoute)} is not built`).toBe(true);
    }
    for (const { oldRoute, newRoute } of [...b3Map.categories, ...applyMap.categories]) {
      const from = served(oldRoute, locale);
      expect(redirectFor(from).destination, from).toBe(served(final(newRoute), locale));
    }
    for (const { oldRoute, redirectsTo } of b3Map.removedCategories) {
      const from = served(oldRoute, locale);
      expect(redirectFor(from).destination, from).toBe(served(final(redirectsTo), locale));
      expect(
        routes2.has(final(redirectsTo).split('#')[0]),
        `${final(redirectsTo)} is not built`
      ).toBe(true);
    }
  });
});

// The stale 1.x copy missed the Pro check for card terminal extensions.
// The 1.11.10 plugin card may still open this address.
// The 2.0 beta announcements and the wcpos.com beta card linked the root beta address.
describe('the old upgrade and beta addresses lead to the one maintained guide', () => {
  it.each(locales)('in %s, each redirects permanently in one hop', (locale) => {
    for (const from of [
      served('/getting-started/upgrading-to-2', locale, '/1.x'),
      served('/getting-started/testing-the-beta', locale, '/1.x'),
      served('/getting-started/testing-the-beta', locale),
    ]) {
      const hit = redirectFor(from);
      expect(hit, `${from} has no redirect`).not.toBeNull();
      expect(hit.destination, from).toBe(served('/getting-started/upgrade-2-0', locale));
      expect(redirects.find((rule) => rule.source === hit.source), from).toMatchObject({
        permanent: true,
      });
      expect(redirectFor(hit.destination), from).toBeNull();
      expect(routes2.has('/getting-started/upgrade-2-0'), from).toBe(true);
    }
  });
});

// /versions was a 2023 placeholder page whose whole body was the word "Versions".
describe('the old versions address leads to the previous versions page', () => {
  it.each(locales)('in %s, it redirects permanently in one hop', (locale) => {
    const from = served('/versions', locale);
    const hit = redirectFor(from);
    expect(hit, `${from} has no redirect`).not.toBeNull();
    expect(hit.destination, from).toBe(served('/releases/previous-versions', locale));
    expect(redirects.find((rule) => rule.source === hit.source), from).toMatchObject({
      permanent: true,
    });
    expect(redirectFor(hit.destination), from).toBeNull();
    expect(routes2.has('/releases/previous-versions'), from).toBe(true);
  });

  it('has no page left at the old address', () => {
    expect(fs.existsSync(path.join(root, 'src/pages/versions.mdx'))).toBe(false);
  });
});

describe('no redirect takes a live page off the site', () => {
  it.each(locales)(
    'in %s, no 2.x root route or /1.x route matches a redirect',
    (locale) => {
      const live = [
        ...[...routes2].map((route) => served(route, locale)),
        ...[...routes1].map((route) => served(route, locale, '/1.x')),
      ];
      const caught = live
        .map((pathname) => [pathname, redirectFor(pathname)])
        .filter(([, hit]) => hit)
        .map(([pathname, hit]) => `${pathname} <- ${hit.source}`);
      expect(caught).toEqual([]);
    }
  );

  it('leaves new-scheme codes at the root and sends legacy ones to /1.x', () => {
    expect(redirectFor('/error-codes/SYNC101')).toBeNull();
    expect(redirectFor('/de/error-codes/SYNC101')).toBeNull();
    expect(redirectFor('/error-codes/SY01001').destination).toBe(
      '/1.x/error-codes/SY01001'
    );
    expect(redirectFor('/ja/error-codes/py').destination).toBe(
      '/ja/1.x/error-codes/py'
    );
  });

  it.each(locales)('sends %s 0.4.x URLs to the locale home', (locale) => {
    const home = served('/', locale);
    for (const route of ['/', '/getting-started/installation']) {
      const hit = redirectFor(served(route, locale, '/0.4.x'));
      expect(hit && hit.destination).toBe(home);
    }
  });
});

describe('flip-only redirects for the app and renamed categories', () => {
  it.each(locales)('leaves %s card-readers URLs on the live page', (locale) => {
    expect(redirectFor(served('/hardware/card-readers', locale))).toBeNull();
  });

  it.each(locales)('redirects %s categories to their 2.x names', (locale) => {
    expect(
      redirectFor(served('/category/managing-your-store', locale)).destination
    ).toBe(
      served(
        final(b3Map.categories.find(
          ({ oldRoute }) => oldRoute === '/category/manage-your-store'
        ).newRoute),
        locale
      )
    );
    expect(
      redirectFor(served('/category/developer-reference', locale)).destination
    ).toBe(
      served(
        final(b3Map.categories.find(
          ({ oldRoute }) => oldRoute === '/category/developers'
        ).newRoute),
        locale
      )
    );
  });
});

describe('the translation queue', () => {
  it('queues 2.x since docs#589 and skips 0.4.x for good', () => {
    const exclude = new RegExp(AUDIT_EXCLUDE_DEFAULT);
    expect(exclude.test('version-2.x')).toBe(false);
    expect(exclude.test('versioned_docs/version-2.x/pos/cart.mdx')).toBe(false);
    expect(
      exclude.test('i18n/en/docusaurus-plugin-content-docs/version-2.x.json')
    ).toBe(false);
    expect(exclude.test('versioned_docs/version-0.4.x/intro.md')).toBe(true);
  });
});

describe('Markdown negotiation under /1.x', () => {
  const markdown = (url) =>
    middleware(new Request(url, { headers: { accept: 'text/markdown' } }));

  it.each(['/1.x', '/1.x/pos/cart', '/de/1.x/pos/cart'])(
    'lets %s fall through to the HTML page (1.x has no .md routes)',
    (pathname) => {
      const res = markdown(`https://docs.wcpos.com${pathname}`);
      expect(res.headers.get('x-middleware-rewrite')).toBeNull();
      expect(res.headers.get('x-middleware-next')).toBe('1');
    }
  );

  it('still rewrites root-version pages to their .md', () => {
    expect(
      markdown('https://docs.wcpos.com/pos/cart').headers.get(
        'x-middleware-rewrite'
      )
    ).toBe('https://docs.wcpos.com/pos/cart.md');
    expect(
      markdown('https://docs.wcpos.com/de/1.xylophone').headers.get(
        'x-middleware-rewrite'
      )
    ).toBe('https://docs.wcpos.com/de/1.xylophone.md');
  });
});
