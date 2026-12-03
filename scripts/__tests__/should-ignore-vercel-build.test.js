/* global describe, it, expect */
const { shouldIgnoreVercelBuild } = require('../should-ignore-vercel-build');

describe('shouldIgnoreVercelBuild', () => {
  it('skips Vercel preview builds for automated docs translation branches', () => {
    expect(
      shouldIgnoreVercelBuild({ VERCEL_GIT_COMMIT_REF: 'docs-translate/20260923-101500' })
    ).toBe(true);
  });

  it('allows Vercel builds for former Aide branches, main and other branches', () => {
    expect(
      shouldIgnoreVercelBuild({ VERCEL_GIT_COMMIT_REF: 'aide/docs-translations-2026-05-18' })
    ).toBe(false);
    expect(shouldIgnoreVercelBuild({ VERCEL_GIT_COMMIT_REF: 'main' })).toBe(false);
    expect(shouldIgnoreVercelBuild({ VERCEL_GIT_COMMIT_REF: 'feature/docs-update' })).toBe(false);
  });

  it('allows Vercel builds when Vercel does not provide a branch name', () => {
    expect(shouldIgnoreVercelBuild({})).toBe(false);
  });

  it('skips previews authored by wcpos-mini[bot] and nothing else (env x author x branch)', () => {
    const cases = [
      ['production', 'wcpos-mini[bot]', 'main', false],
      ['production', 'kilbot', 'main', false],
      ['production', 'wcpos-mini[bot]', 'docs-translate/20261203-091200', true],
      ['production', 'kilbot', 'docs-translate/20261203-091200', true],
      ['preview', 'wcpos-mini[bot]', 'fix/some-branch', true],
      ['preview', 'kilbot', 'fix/some-branch', false],
      ['preview', 'wcpos-mini[bot]', 'docs-translate/20261203-091200', true],
      ['preview', 'kilbot', 'docs-translate/20261203-091200', true],
    ];
    for (const [VERCEL_ENV, VERCEL_GIT_COMMIT_AUTHOR_LOGIN, VERCEL_GIT_COMMIT_REF, expected] of cases) {
      expect(shouldIgnoreVercelBuild({ VERCEL_ENV, VERCEL_GIT_COMMIT_AUTHOR_LOGIN, VERCEL_GIT_COMMIT_REF })).toBe(expected);
    }
  });
});
