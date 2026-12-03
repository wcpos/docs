#!/usr/bin/env node

const DOCS_TRANSLATION_BRANCH_PREFIX = 'docs-translate/';
// Bot commits get no Vercel preview; production deploys still build.
const BOT_AUTHOR_LOGIN = 'wcpos-mini[bot]';

function shouldIgnoreVercelBuild(env = process.env) {
  const branch = env.VERCEL_GIT_COMMIT_REF || '';
  return (
    branch.startsWith(DOCS_TRANSLATION_BRANCH_PREFIX) ||
    (env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_AUTHOR_LOGIN === BOT_AUTHOR_LOGIN)
  );
}

function main() {
  const branch = process.env.VERCEL_GIT_COMMIT_REF || '(unknown)';

  if (shouldIgnoreVercelBuild(process.env)) {
    console.log(`Skipping Vercel build for branch: ${branch} (env: ${process.env.VERCEL_ENV || '(unknown)'}, author: ${process.env.VERCEL_GIT_COMMIT_AUTHOR_LOGIN || '(unknown)'})`);
    process.exitCode = 0;
    return;
  }

  console.log(`Allowing Vercel build for branch: ${branch}`);
  process.exitCode = 1;
}

if (require.main === module) {
  main();
}

module.exports = {
  shouldIgnoreVercelBuild,
};
