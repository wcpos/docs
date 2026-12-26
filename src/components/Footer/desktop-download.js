// 1.11.12 is the last 1.x desktop app; the 2.x app that an unversioned link
// serves cannot log in to a 1.11 plugin.
const docsVersion = '1.x';
const last1xVersion = 'v1.11.12';

const unversionedDownload =
  /^https:\/\/updates\.wcpos\.com\/v1\/electron\/download\/[^/?#]+$/;

// Pin an unversioned desktop download to the last 1.x app on a 1.x docs page.
// `version` is what useActiveVersion() returns. Pure, for the tests.
export function footerHref(href, version) {
  if (!version || version.name !== docsVersion) {
    return href;
  }
  return unversionedDownload.test(href) ? `${href}/${last1xVersion}` : href;
}
