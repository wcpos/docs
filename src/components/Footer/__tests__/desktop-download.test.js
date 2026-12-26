import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import config from '../../../../docusaurus.config.js';
import { footerHref } from '../desktop-download';

const intro1x = fs.readFileSync(
  path.join(
    __dirname,
    '../../../../versioned_docs/version-1.x/getting-started/index.mdx'
  ),
  'utf8'
);
const introTargets = Array.from(
  intro1x.matchAll(/href="([^"]+)"|\]\(([^)\s]+)\)/g),
  ([, href, markdown]) => href || markdown
);

const hrefs = config.themeConfig.footer.links
  .flatMap(({ items }) => items)
  .map(({ href }) => href)
  .filter(Boolean);
const isDownload = (href) => href.includes('/electron/download/');
const downloads = hrefs.filter(isDownload);
const others = hrefs.filter((href) => !isDownload(href));

describe('footerHref', () => {
  it('pins the three desktop downloads on 1.x pages, as the 1.x intro does', () => {
    const pinned = downloads.map((href) => footerHref(href, { name: '1.x' }));

    expect(downloads).toHaveLength(3);
    expect(pinned).toEqual(downloads.map((href) => `${href}/v1.11.12`));
    expect(pinned.filter((href) => !introTargets.includes(href))).toEqual([]);
  });

  it('leaves every other footer link alone on 1.x pages', () => {
    expect(others.length).toBeGreaterThan(0);
    expect(others.map((href) => footerHref(href, { name: '1.x' }))).toEqual(
      others
    );
  });

  it.each([[{ name: '2.x' }], [null], [undefined]])(
    'changes no footer link for version %o',
    (version) => {
      expect(hrefs.map((href) => footerHref(href, version))).toEqual(hrefs);
    }
  );

  it('leaves a link with a version, and no link, alone on 1.x pages', () => {
    const versioned = `${downloads[0]}/v1.11.0`;

    expect(footerHref(versioned, { name: '1.x' })).toBe(versioned);
    expect(footerHref(undefined, { name: '1.x' })).toBeUndefined();
  });
});
