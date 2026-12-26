const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// The script uses macOS /usr/bin/lockf and runs only on the Mac mini.
describe.skipIf(process.platform !== 'darwin')('translate-docs-local.sh', () => {
// Each integration case starts many CLI processes on the shared Mac mini.
vi.setConfig({ testTimeout: 25000 });

const script = path.resolve(__dirname, '../translate-docs-local.sh');
let source, root, bin, wt, copy, callsFile, env;
const readCalls = () => fs.readFileSync(callsFile, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const isCall = (call, tool, ...args) => call.tool === tool && args.every(arg => call.args.includes(arg));
const models = result => result.calls.filter(c => ['codex', 'claude'].includes(c.tool));
const body = () => fs.readFileSync(path.join(wt, '.translate/pr-body.md'), 'utf8');
const pr = { number: 42, headRefName: 'docs-translate/existing', url: 'https://example.test/pr/42', isCrossRepository: false };
const gates = ['validate-frontmatter.js', 'check-translation-completeness.js', 'check-translation-safety.js'];
const APP_MESSAGES = 'scripts/docs-translation/app-messages.json';
function run(config = {}, args = [], overrides = {}) {
  fs.writeFileSync(path.join(wt, APP_MESSAGES), JSON.stringify({ tag: config.tag ?? '2026.12.7' }));
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify(config));
  fs.writeFileSync(callsFile, '');
  fs.writeFileSync(path.join(root, 'executions.txt'), '');
  const result = spawnSync('/bin/bash', [copy, ...args], { env: { ...env, ...overrides }, encoding: 'utf8', timeout: 20000 });
  assert.ifError(result.error);
  const calls = readCalls();
  const apply = calls.findIndex(c => isCall(c, 'node', 'scripts/docs-translation/apply.js', '--results'));
  if (apply >= 0) {
    assert.deepEqual(calls[apply - 1].args, ['scripts/docs-translation/apply.js', '--plan', '.translate/plan.json', '--failed-state', '.translate/failed-state.json']);
    assert.equal(calls[apply - 1].tool, 'node');
    assert.ok(calls.findLastIndex(c => ['codex', 'claude'].includes(c.tool)) < apply - 1);
  }
  return { ...result, calls };
}
function assertFailed(result, reason, withWorktree = true) {
  assert.equal(result.status, 1, result.stderr);
  const summary = `[translate-docs-local] FAILED: ${reason}` + (withWorktree ? ` (worktree: ${wt}, logs: ${wt}/.translate/logs)` : '');
  for (const output of [result.stdout, result.stderr]) assert.equal(output.trimEnd().split('\n').at(-1), summary);
}

beforeAll(() => {
  source = fs.readFileSync(script, 'utf8');
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'translate-docs-local-')));
  bin = path.join(root, 'bin');
  wt = path.join(root, '.claude/worktrees/docs-translate');
  copy = path.join(root, 'translate-docs-local.sh');
  callsFile = path.join(root, 'calls.jsonl');
  env = { ...process.env, TMPDIR: root, TRANSLATE_REPO_ROOT: root };
  for (const key of ['TRANSLATE_LOCAL_REEXEC', 'TRANSLATE_TRANSLATOR', 'TRANSLATE_MODEL', 'TRANSLATE_REVIEW_MODEL', 'TRANSLATE_EFFORT']) delete env[key];
  for (const dir of [bin, path.join(wt, 'scripts/docs-translation'), path.join(wt, 'i18n')]) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(wt, 'scripts/docs-translation/translate-prompt.md'), 'TRANSLATE\n## Packets for this run\n');
  fs.writeFileSync(path.join(wt, 'scripts/docs-translation/review-prompt.md'), 'REVIEW\n## Packets for this run\n');
  // Redirect command lookup, shorten the timeout, and record executed paths in this isolated copy.
  fs.writeFileSync(copy, source.replace(/^PATH=.*$/m, 'PATH=' + JSON.stringify(bin) + ':$PATH').replace('CALL_TIMEOUT=1800', 'CALL_TIMEOUT=1')
    .replace('set -euo pipefail\n', 'set -euo pipefail\nprintf \'%s\\n\' "$0" >> ' + JSON.stringify(path.join(root, 'executions.txt')) + '\n'));
  const stub = String.raw`#!@NODE@
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const root = path.dirname(__dirname), tool = path.basename(process.argv[1]), args = process.argv.slice(2);
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json')));
const wt = path.join(root, '.claude/worktrees/docs-translate');
fs.appendFileSync(path.join(root, 'calls.jsonl'), JSON.stringify({ tool, args, cwd: process.cwd(), base: process.env.BASE_REF,
  author: process.env.GIT_AUTHOR_NAME + ' <' + process.env.GIT_AUTHOR_EMAIL + '>', committer: process.env.GIT_COMMITTER_NAME + ' <' + process.env.GIT_COMMITTER_EMAIL + '>' }) + '\n');
if (tool === 'git') {
  if (args.includes('fetch') && config.fetchFails) process.exit(1);
  if (args.includes('push') && config.pushFails) process.exit(1);
  if (args.includes('rev-parse')) {
    if (config.revParseFails) process.exit(1);
    if (args.includes('--short')) console.log('abc1234');
  }
  if (args.includes('show')) {
    if (!config.reexec) process.exit(1);
    process.stdout.write(fs.readFileSync(path.join(root, 'translate-docs-local.sh'), 'utf8') + (config.reexec === 'updated' ? '\n# updated\n' : ''));
  }
  if (args.includes('list') && !config.newWorktree) console.log([wt, ...(config.lanes || []).map(lane => wt + '-' + lane)].map(dir => 'worktree ' + dir).join('\n'));
  if (args.includes('status') && fs.existsSync('.translate/accepted')) console.log(' M i18n/translation-state.json');
  if (args.includes('diff') && args.includes('--quiet')) process.exit(config.noAttempts ? 0 : 1);
  if (args.includes('diff')) console.log(JSON.parse(fs.readFileSync('.translate/accepted')).join('\n'));
  if (args.includes('merge') && !args.includes('--abort') && config.conflict) process.exit(1);
} else if (tool === 'gh') {
  if (args[0] === 'release') {
    if (config.releasesFail) process.exit(1);
    const tags = cp.spawnSync('jq', ['-r', args[args.indexOf('--jq') + 1]], { input: JSON.stringify((config.releases || ['v2.0.7']).map(tagName => ({ tagName }))), encoding: 'utf8' });
    process.stdout.write(tags.stdout);
    process.exit(tags.status);
  }
  if (args[0] === 'api') {
    if (config.versionFails) process.exit(1);
    console.log(JSON.stringify({ version: config.version || '2026.12.7' }));
  }
  if (args[1] === 'list') {
    const filtered = cp.spawnSync('jq', [args[args.indexOf('--jq') + 1]], { input: JSON.stringify(config.prs || (config.pr ? [config.pr] : [])), encoding: 'utf8' });
    process.stdout.write(filtered.stdout);
    process.exit(filtered.status);
  }
  if (args[0] === 'pr' && args[1] === 'comment' && config.commentFails) process.exit(1);
  if (args[0] === 'pr' && args[1] === 'create' && config.createFails) process.exit(1);
  if (args[1] === 'create' && args[0] === 'pr') console.log('https://example.test/pr/1');
  if (args[0] === 'label' && config.labelExists) process.exit(1);
} else if (tool === 'pnpm') {
  if (args[0] === 'write-translations') console.log('English UI strings regenerated');
} else if (tool === 'node') {
  if (args[0] === 'scripts/docs-translation/worklist.js') {
    if (config.worklistFails) process.exit(3);
    const counts = config.counts || [2, 1], names = config.packets || ['fr-01', 'de-01'], locales = {};
    fs.mkdirSync('.translate/work', { recursive: true });
    counts.forEach((n, i) => {
      const locale = names[i].replace(/-\d+$/, ''); locales[locale] = n;
      const packet = { locale, count: n };
      const units = Object.fromEntries(Array.from({ length: config.packetUnits ?? 1 }, (_, k) => ['u' + k, {}]));
      packet.files = Object.fromEntries(Array.from({ length: config.packetFiles ?? 1 }, (_, j) => ['i18n/' + locale + '/p' + j + '.mdx', { units }]));
      fs.writeFileSync('.translate/work/' + names[i] + '.json', JSON.stringify(packet));
    });
    fs.writeFileSync('.translate/plan.json', '{}');
    const total = counts.reduce((a, b) => a + b, 0);
    console.log(JSON.stringify({ total, packets: counts.length, targets: { translate: counts.length, refresh: 0, record: 0, unchanged: 0, deferred: 0 }, deferred_units: config.deferred || 0, locales }));
  } else if (args[0] === 'scripts/docs-translation/apply.js') {
    if (args.includes('--failed-state')) {
      fs.writeFileSync(args[args.indexOf('--failed-state') + 1], '{"failed":true}');
      process.exit(0);
    }
    const results = fs.readdirSync('.translate/results').filter(f => f.endsWith('.json'));
    const packets = results.map(f => JSON.parse(fs.readFileSync('.translate/work/' + f)));
    const files = results.map((f, i) => 'i18n/' + packets[i].locale + '/' + f);
    files.push(...(config.refresh || []));
    const report = { applied: packets.reduce((n, p) => n + p.count, 0), rejected: 0, warnings: 0, missing: 0, files: files.length, incomplete: 0 };
    fs.writeFileSync('.translate/report.json', JSON.stringify(report));
    fs.writeFileSync('.translate/report.md', 'REPORT\n');
    if (files.length || config.record) fs.writeFileSync('.translate/accepted', JSON.stringify([...files, 'i18n/en/code.json', 'i18n/translation-state.json']));
    console.log(JSON.stringify(report));
  } else if (args[0] === 'scripts/build-app-messages.js') {
    process.exit(config.buildFails ? 1 : 0);
  } else if (args[0] === 'scripts/sync-translations.js') {
    process.exit(0);
  } else if (['scripts/validate-frontmatter.js', 'scripts/check-translation-completeness.js', 'scripts/check-translation-safety.js'].includes(args[0])) {
    process.exit(config.invalid === path.basename(args[0]) ? 1 : 0);
  } else process.exit(99);
} else if (tool === 'codex' || tool === 'claude') {
  const prompt = fs.readFileSync(0, 'utf8');
  fs.appendFileSync(path.join(root, 'calls.jsonl'), JSON.stringify({ tool: 'prompt', prompt }) + '\n');
  console.log('MODEL LOG');
  if (config.tamper && prompt.startsWith(config.tamper)) fs.writeFileSync('.translate/plan.json', '{"tampered":true}');
  if (config.fail && prompt.includes('/de-01.json')) process.exit(1);
  if (config.failPackets?.some(name => prompt.includes('/work/' + name + '.json'))) process.exit(1);
  if (prompt.startsWith('REVIEW') && tool === 'codex' && config.rejectReviewModel && args[args.indexOf('-m') + 1] === config.rejectReviewModel) {
    process.stderr.write('ERROR: ' + JSON.stringify({ error: { message: "The '" + config.rejectReviewModel + "' model is not supported when using Codex with a ChatGPT account." } }) + '\n');
    process.exit(1);
  }
  if (prompt.startsWith('REVIEW') && config.crashReviewPackets?.some(name => prompt.includes('/work/' + name + '.json'))) {
    process.stderr.write('ERROR: {"error":{"message":"stream disconnected"}}\n');
    process.exit(1);
  }
  if (prompt.startsWith('REVIEW') && (config.failReview || config.failReviewPackets?.some(name => prompt.includes('/work/' + name + '.json')))) {
    const model = args[args.indexOf(tool === 'codex' ? '-m' : '--model') + 1];
    process.stderr.write('ERROR: ' + JSON.stringify({ error: { message: "The '" + model + "' model is not supported when using Codex with a ChatGPT account." } }) + '\n');
    process.exit(1);
  }
  if (config.silentReviewFailure && prompt.startsWith('REVIEW')) process.exit(3);
  if (config.hang) {
    const child = cp.spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' });
    fs.writeFileSync(path.join(root, 'child.pid'), String(child.pid));
    setInterval(() => {}, 1000);
  } else if (!config.noResults) {
    for (const match of prompt.matchAll(/-> (\.translate\/results\/([\w-]+)\.json)/g)) {
      const packet = JSON.parse(fs.readFileSync('.translate/work/' + match[2] + '.json', 'utf8'));
      const locale = packet.locale;
      const empty = prompt.includes('/work/' + match[2] + '.json') && (
        (prompt.startsWith('TRANSLATE') && config.emptyPackets?.includes(match[2])) ||
        (prompt.startsWith('REVIEW') && config.emptyReviewPackets?.includes(match[2])));
      const blank = prompt.startsWith('TRANSLATE') && prompt.includes('/work/' + match[2] + '.json') && config.blankPackets?.includes(match[2]);
      const wrongLocale = prompt.startsWith('TRANSLATE') && prompt.includes('/work/' + match[2] + '.json') && config.wrongLocalePackets?.includes(match[2]);
      const stray = prompt.startsWith('TRANSLATE') && prompt.includes('/work/' + match[2] + '.json') && config.strayPackets?.includes(match[2]);
      const files = Object.fromEntries(Object.entries(packet.files).map(([target, entry], j) => [target,
        Object.fromEntries(Object.keys(entry.units).map((id, k) => [id, blank ? (j === 0 && k === 0 ? null : '  ') : 't']))]));
      const result = empty ? { locale: 'x', files: {} } : {
        locale: wrongLocale ? 'xx' : locale,
        files: stray ? { ['i18n/' + locale + '/stray.mdx']: { u0: 't' } } : files,
      };
      fs.writeFileSync(match[1], JSON.stringify(result));
    }
  }
}
`.replace('@NODE@', process.execPath);
  for (const tool of ['git', 'gh', 'pnpm', 'node', 'codex', 'claude']) fs.writeFileSync(path.join(bin, tool), stub, { mode: 0o755 });
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

it('is executable Bash and contains no forbidden commands or models', () => {
  const syntax = spawnSync('/bin/bash', ['-n', script], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.match(source, /^#!\/bin\/bash\nset -euo pipefail/);
  assert.ok(fs.statSync(script).mode & 0o111);
  for (const forbidden of ['--force', 'push origin main', 'gh pr merge', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'MAX_PER_CALL', '--max-per-call', 'TRANSLATE_CHUNK_SELFTEST']) assert.ok(!source.includes(forbidden), forbidden);
  assert.doesNotMatch(source, /gpt-5\./);
});

it('applies an empty plan and exits 0 without any model, commit, or push', () => {
  const result = run({ counts: [] });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /nothing to translate/);
  assert.equal(models(result).length, 0);
  assert.ok(result.calls.some(c => isCall(c, 'node', 'scripts/docs-translation/apply.js')));
  assert.ok(!result.calls.some(c => isCall(c, 'git', 'commit') || isCall(c, 'git', 'push')));
});

it.each(['updated', 'identical', false].flatMap(reexec => [[], [2, 1]].map(counts => ({ counts, reexec }))))('prints a dry-run summary, preserving arguments across exactly one self-update: %j', ({ counts, reexec }) => {
  const result = run({ counts, reexec }, ['--dry-run', '--base', 'stack', '--locale', 'de', '--locale', 'fr', '--max-units', '7']);
  assert.equal(result.status, 0, result.stderr);
  const executions = fs.readFileSync(path.join(root, 'executions.txt'), 'utf8').trim().split('\n');
  assert.equal(executions.length, 2);
  assert.equal(executions[0], copy);
  assert.notEqual(executions[1], copy);
  assert.notEqual(executions[1], copy);
  assert.equal(fs.readFileSync(executions[1], 'utf8'), fs.readFileSync(copy, 'utf8') + (reexec === 'updated' ? '\n# updated\n' : ''));
  assert.equal(JSON.parse(result.stdout).total, counts.reduce((a, b) => a + b, 0));
  assert.equal(result.calls.filter(c => isCall(c, 'git', 'show', 'origin/stack:scripts/translate-docs-local.sh')).length, 1);
  assert.equal(result.calls.filter(c => isCall(c, 'git', 'fetch')).length, 2);
  assert.ok(result.calls.some(c => isCall(c, 'git', 'checkout', 'origin/stack')));
  assert.deepEqual(result.calls.find(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js')).args, ['scripts/docs-translation/worklist.js', '--out', '.translate/work', '--plan', '.translate/plan.json', '--locale', 'de', '--locale', 'fr', '--hold-rounds', 'stack', '--max-units', '7']);
  assert.equal(models(result).length, 0);
  assert.ok(!result.calls.some(c => isCall(c, 'node', 'scripts/docs-translation/apply.js') || isCall(c, 'git', 'commit') || isCall(c, 'git', 'push')));
  assert.ok(!fs.existsSync(path.join(wt, '.translate/results')));
});

it('translates and reviews each sorted packet with the reference CLI arguments and publishes the report after all gates', () => {
  const result = run({ deferred: 17, newWorktree: true, labelExists: true });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(models(result).map(c => c.args), ['gpt-6-luna', 'gpt-6-luna', 'gpt-6-luna', 'gpt-6-luna'].map(model => ['exec', '-m', model, '-c', 'model_reasoning_effort="medium"', '-c', 'approval_policy="never"', '-c', 'tool_output_token_limit=25000', '-s', 'workspace-write', '-C', wt, '-']));
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['de-01', 'de-01', 'fr-01', 'fr-01']);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  for (const packet of ['de-01', 'fr-01']) for (const prefix of ['', 'review-']) assert.match(fs.readFileSync(path.join(wt, '.translate/logs/' + prefix + packet + '.log'), 'utf8'), /MODEL LOG/);
  assert.deepEqual(result.calls.filter(c => c.tool === 'pnpm').map(c => c.args), [['install', '--prefer-offline', '--silent'], ['write-translations', '--locale', 'en']]);
  assert.ok(result.calls.findIndex(c => isCall(c, 'pnpm', 'write-translations')) < result.calls.findIndex(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js')));
  assert.ok(result.calls.some(c => isCall(c, 'node', '--max-units', '1500')));
  assert.deepEqual(result.calls.find(c => isCall(c, 'node', 'scripts/docs-translation/apply.js', '--results')).args, ['scripts/docs-translation/apply.js', '--plan', '.translate/plan.json', '--results', '.translate/results', '--report', '.translate/report.json', '--report-md', '.translate/report.md']);
  assert.ok(result.calls.some(c => isCall(c, 'git', 'worktree', 'add', '--detach', wt, 'origin/main')));
  assert.ok(result.calls.some(c => isCall(c, 'git', 'add', 'i18n')));
  const commit = result.calls.findIndex(c => isCall(c, 'git', 'commit', 'docs(i18n): translate 3 units in 2 files'));
  const push = result.calls.findIndex(c => isCall(c, 'git', 'push', '--quiet', '-u', 'origin'));
  assert.ok(commit >= 0 && push > commit);
  for (const [i, gate] of gates.entries()) {
    const index = result.calls.findIndex(c => isCall(c, 'node', 'scripts/' + gate));
    assert.ok(index > commit && index < push);
    assert.equal(result.calls[index].base, 'origin/main');
    assert.deepEqual(result.calls[index].args.slice(1), i === 0 ? ['--check', '--changed'] : i === 1 ? ['--changed'] : []);
  }
  assert.match(body(), /^Applied 3 of 3 planned units in 2 files \(de, fr\); rejected: 0; no result: 0; translator: codex \(gpt-6-luna\); review: gpt-6-luna; deferred: 17 units\.\n\nREPORT\n\nGenerated by scripts\/translate-docs-local.sh at \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\.\n$/);
  assert.match(result.stdout, /\[translate-docs-local\] units: planned 3, done 3, rejected 0, no result 0, deferred 17; review: 2 of 2 calls ok\n/);
  assert.doesNotMatch(result.stdout, /WARNING: no review call succeeded/);
  const create = result.calls.find(c => isCall(c, 'gh', 'pr', 'create', '-R', 'wcpos/docs', '--base', 'main', '--label', 'docs-translate', '--body-file', '.translate/pr-body.md'));
  assert.ok(create);
  assert.match(create.args[create.args.indexOf('--head') + 1], /^docs-translate\/\d{8}-\d{6}$/);
  assert.match(create.args[create.args.indexOf('--title') + 1], /^docs\(i18n\): automated docs translations \d{4}-\d\d-\d\d$/);
  assert.match(result.stdout, /https:\/\/example.test\/pr\/1/);
  assert.ok(result.calls.filter(c => models(result).includes(c) || (c.tool === 'git' && ['reset', 'clean', 'checkout', 'add', 'commit', 'push'].includes(c.args[0]))).every(c => c.cwd === wt));
});

it('continues after a failed packet and lets CLI flags override environment models and effort', () => {
  const result = run({ failPackets: ['de-01', 'de-01-a'] }, ['--translator', 'codex', '--model', 'chosen', '--review-model', 'chosen-review', '--effort', 'high'], { TRANSLATE_TRANSLATOR: 'claude', TRANSLATE_MODEL: 'env-model', TRANSLATE_REVIEW_MODEL: 'env-review', TRANSLATE_EFFORT: 'low' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(models(result).map(c => c.args[c.args.indexOf('-m') + 1]), ['chosen', 'chosen', 'chosen', 'chosen-review']);
  assert.ok(models(result).every(c => c.tool === 'codex' && c.args.includes('model_reasoning_effort="high"')));
  assert.match(result.stdout, /packet de-01 failed or timed out; continuing/);
  assert.match(body(), /^Applied 2 of 3 planned units in 1 files \(fr\); rejected: 0; no result: 0; translator: codex \(chosen\); review: chosen-review;/);
});

it('cleans orphan translations immediately after English regeneration', () => {
  const result = run({ counts: [] });
  assert.equal(result.status, 0, result.stderr);
  const regeneration = result.calls.findIndex(c => isCall(c, 'pnpm', 'write-translations'));
  assert.deepEqual(result.calls[regeneration + 1].args, ['scripts/sync-translations.js', '--clean']);
  assert.equal(result.calls[regeneration + 1].tool, 'node');
});

const appTexts = result => ({
  lines: result.stdout.split('\n').filter(line => line.includes('app texts: ')).map(line => line.replace('[translate-docs-local] ', '')),
  builds: result.calls.filter(c => isCall(c, 'node', 'scripts/build-app-messages.js')).map(c => c.args[1]),
  staged: result.calls.some(c => isCall(c, 'git', 'add', APP_MESSAGES)),
  body: body().split('\n').filter(line => line.includes('app texts')),
});

it('refreshes the app texts to a newer released app before the worklist, staged and named in the PR body', () => {
  const result = run({ releases: ['v2.1.1'], version: '2027.1.3' });
  assert.equal(result.status, 0, result.stderr);
  const line = 'app texts: refreshed from 2026.12.7 to 2027.1.3 (app v2.1.1)';
  assert.deepEqual(appTexts(result), { lines: [line], builds: ['2027.1.3'], staged: true, body: [line] });
  assert.ok(body().includes('\n\n' + line + '\n\nREPORT\n'), body());
  const at = (...call) => result.calls.findIndex(c => isCall(c, ...call));
  const sequence = [at('node', 'scripts/sync-translations.js'), at('node', 'scripts/build-app-messages.js'), at('git', 'add', APP_MESSAGES), at('node', 'scripts/docs-translation/worklist.js')];
  assert.deepEqual(sequence, [...sequence].sort((a, b) => a - b));
  assert.deepEqual(result.calls[sequence[2]].args, ['add', APP_MESSAGES]);
  assert.deepEqual(result.calls.find(c => isCall(c, 'gh', 'release')).args.slice(0, -1), ['release', 'list', '-R', 'wcpos/monorepo', '--exclude-drafts', '--exclude-pre-releases', '--limit', '100', '--json', 'tagName', '--jq']);
  assert.deepEqual(result.calls.find(c => isCall(c, 'gh', 'api')).args, ['api', '-H', 'Accept: application/vnd.github.raw+json',
    'repos/wcpos/monorepo/contents/packages/core/src/contexts/translations/translation-version.json?ref=refs/tags/v2.1.1']);
});

it.each([
  ['2026.12.7', '2026.12.7', '2026.12.7, as in app v2.0.7'],
  ['2026.12.7', '2026.12.2', 'kept 2026.12.7; app v2.0.7 has the older 2026.12.2'],
  ['2026.12.10', '2026.12.7', 'kept 2026.12.10; app v2.0.7 has the older 2026.12.7'],
])('keeps the app texts of %s when the app has %s', (tag, version, line) => {
  const result = run({ tag, version });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(appTexts(result), { lines: ['app texts: ' + line], builds: [], staged: false, body: [] });
});

it('takes the highest v2 release, not the newest one, and compares versions as numbers', () => {
  const result = run({ releases: ['v1.11.12', 'v2.9.3', 'v2.10.0', 'v2.11.0-beta.1', 'v3.0.0', 'v2.9.2'], version: '2026.12.10' });
  assert.deepEqual(appTexts(result).lines, ['app texts: refreshed from 2026.12.7 to 2026.12.10 (app v2.10.0)']);
});

it.each([
  [{ releasesFail: true }, 'the release list could not be read'],
  [{ releases: ['v1.11.12', 'e2e-screenshots-1'] }, 'no v2 release found'],
  [{ versionFails: true }, 'the texts version of app v2.0.7 could not be read'],
  [{ version: 'next' }, 'app v2.0.7 names no valid texts version'],
  [{ version: '2027.1.3', buildFails: true }, 'the texts of 2027.1.3 could not be built'],
])('translates and publishes with the committed app texts after a failed refresh: %j', (config, problem) => {
  const result = run(config);
  assert.equal(result.status, 0, result.stderr);
  const line = `app texts: NOT refreshed (${problem}); using 2026.12.7`;
  assert.deepEqual(appTexts(result), { lines: [line], builds: config.buildFails ? ['2027.1.3'] : [], staged: false, body: [line] });
  assert.ok(body().includes('\n\n' + line + '\n\nREPORT\n'), body());
  assert.equal(result.calls.some(c => isCall(c, 'git', 'checkout', '--', APP_MESSAGES)), Boolean(config.buildFails));
  assert.equal(models(result).length, 4);
  assert.ok(result.calls.some(c => isCall(c, 'gh', 'pr', 'create')));
});

it('leaves the app texts alone on a dry run', () => {
  const result = run({ version: '2027.1.3' }, ['--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).total, 3);
  assert.ok(!result.calls.some(c => isCall(c, 'gh', 'release') || isCall(c, 'gh', 'api') || isCall(c, 'node', 'scripts/build-app-messages.js')));
});

it('stages regeneration before models, then discards model edits before failed-state and real apply', () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const worklist = result.calls.findIndex(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js'));
  const firstModel = result.calls.indexOf(models(result)[0]);
  const lastModel = result.calls.indexOf(models(result).at(-1));
  assert.deepEqual(result.calls[worklist + 1].args, ['add', '-A', 'i18n']);
  assert.equal(result.calls[worklist + 1].tool, 'git');
  assert.ok(worklist + 1 < firstModel);
  const checkout = result.calls.findIndex(c => isCall(c, 'git', 'checkout', '--', '.'));
  const apply = result.calls.findIndex(c => isCall(c, 'node', 'scripts/docs-translation/apply.js', '--results'));
  assert.ok(checkout > lastModel && checkout + 3 === apply);
  assert.deepEqual(result.calls[checkout + 1].args, ['clean', '-fdq']);
  assert.equal(result.calls[checkout + 1].tool, 'git');
  assert.ok(result.calls.slice(apply + 1).some(c => c.tool === 'git' && JSON.stringify(c.args) === '["add","i18n"]'));
});

it.each(['TRANSLATE', 'REVIEW'])('rejects plan edits made during %s before apply', tamper => {
  const result = run({ counts: [1], tamper });
  assertFailed(result, 'plan.json changed during model calls');
  assert.equal(models(result).length, 2);
  assert.ok(!result.calls.some(c => isCall(c, 'node', 'scripts/docs-translation/apply.js') || isCall(c, 'git', 'commit') || isCall(c, 'git', 'push')));
});

it('reports an unexpected worklist failure on both streams', () => {
  const result = run({ worklistFails: true });
  assert.match(result.stdout, /FAILED: unexpected error at line \d+/);
  assertFailed(result, result.stdout.match(/unexpected error at line \d+/)[0]);
  assert.equal(models(result).length, 0);
  assert.ok(!result.calls.some(c => isCall(c, 'node', 'scripts/docs-translation/apply.js')));
});

it.each(['fetchFails', 'revParseFails'])('reports unexpected %s before creating a worktree', failure => {
  const result = run({ [failure]: true }, [], failure === 'revParseFails' ? { TRANSLATE_REPO_ROOT: '' } : {});
  assert.match(result.stdout, /FAILED: unexpected error at line \d+/);
  assertFailed(result, result.stdout.match(/unexpected error at line \d+/)[0], false);
  assert.ok(!result.calls.some(c => isCall(c, 'git', 'worktree', 'add') || c.tool === 'pnpm'));
});

it.each([
  [['--unknown'], 'unknown argument: --unknown'],
  [['--translator', 'unknown'], 'unknown translator: unknown'],
  ...['', '-1', 'abc'].map(value => [['--max-units', value], 'max-units must be a positive integer']),
  [['--max-units', '0'], 'max-units must be positive'],
])('reports argument failure before creating a worktree: %j', (args, reason) => {
  const result = run({}, args);
  assertFailed(result, reason, false);
  assert.equal(result.calls.length, 0);
});

const FALLBACK_ARGS = ['-p', '--model', 'claude-opus-5-5', '--settings', '{"env":{"ANTHROPIC_BASE_URL":"http://127.0.0.1:3456"}}', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Write,Glob,Grep'];

it('falls back to Opus on the pool lane when Codex rejects the review model', () => {
  const result = run({ rejectReviewModel: 'gpt-6-luna' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(models(result).map(c => c.tool), ['codex', 'codex', 'claude', 'codex', 'claude']);
  for (const call of models(result).filter(c => c.tool === 'claude')) assert.deepEqual(call.args, FALLBACK_ARGS);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'REVIEW', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  assert.match(fs.readFileSync(path.join(wt, '.translate/logs/review-de-01.log'), 'utf8'), /model_not_found|not supported/);
  for (const packet of ['de-01', 'fr-01']) assert.match(fs.readFileSync(path.join(wt, '.translate/logs/review-' + packet + '-fallback.log'), 'utf8'), /MODEL LOG/);
  assert.ok(body().includes("review: claude-opus-5-5 on the pool lane (Codex rejected gpt-6-luna: The 'gpt-6-luna' model is not supported when using Codex with a ChatGPT account.);"), body());
  assert.doesNotMatch(body(), /review: gpt-6-luna[;( ]/);
  assert.match(result.stdout, /; review: 2 of 2 calls ok\n/);
  assert.equal(result.stdout.split('rejected by Codex').length, 2, result.stdout);
  assert.doesNotMatch(result.stdout, /WARNING: no review call succeeded/);
  assert.ok(result.stdout.trimEnd().split('\n').at(-1).endsWith('https://example.test/pr/1'), result.stdout);
});

it('uses Claude Sonnet for both passes and merges into and comments on the open PR and exits 1 after review failure', () => {
  const result = run({ pr, failReview: true }, ['--translator', 'claude']);
  const expected = "none (2 of 2 calls failed, first on sonnet: The 'sonnet' model is not supported when using Codex with a ChatGPT account.)";
  assertFailed(result, 'review failed for 2 of 2 packets after publishing https://example.test/pr/42; review: ' + expected);
  assert.equal(models(result).length, 4);
  assert.ok(models(result).every(c => c.tool === 'claude'));
  for (const call of models(result)) assert.deepEqual(call.args, ['-p', '--model', 'sonnet', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Write,Glob,Grep']);
  assert.ok(result.calls.some(c => isCall(c, 'git', 'checkout', pr.headRefName, 'origin/' + pr.headRefName)));
  assert.ok(result.calls.some(c => isCall(c, 'git', 'merge', '--no-edit', 'origin/main')));
  assert.ok(result.calls.some(c => isCall(c, 'gh', 'pr', 'comment', '42', '--body-file', '.translate/pr-body.md')));
  assert.ok(!result.calls.some(c => isCall(c, 'gh', 'create')));
  assert.match(result.stdout, /review de-01 failed or timed out; continuing/);
  assert.match(result.stdout, /https:\/\/example.test\/pr\/42/);
  assert.ok(body().includes('review: ' + expected + ';'), body());
  assert.match(result.stdout, /review: 0 of 2 calls ok/);
  assert.match(result.stdout, /WARNING: no review call succeeded/);
});

it("commits and merges as the wcpos-mini App, not the caller's git identity", () => {
  const human = { GIT_AUTHOR_NAME: 'Human', GIT_AUTHOR_EMAIL: 'human@example.test', GIT_COMMITTER_NAME: 'Human', GIT_COMMITTER_EMAIL: 'human@example.test' };
  const app = 'wcpos-mini[bot] <336269863+wcpos-mini[bot]@users.noreply.github.com>';
  for (const [config, args] of [[{ pr, failReview: true }, ['--translator', 'claude']], [{ deferred: 17, newWorktree: true, labelExists: true }, []],
    [{ invalid: 'check-translation-safety.js' }, ['--no-review', '--base', 'stack']]]) {
    const result = run(config, args, human);
    const commits = result.calls.filter(c => isCall(c, 'git', 'commit') || (isCall(c, 'git', 'merge') && !c.args.includes('--abort')));
    assert.ok(commits.some(c => isCall(c, 'git', 'commit') || isCall(c, 'git', 'merge', '--no-edit')), JSON.stringify(config));
    for (const call of commits) assert.deepEqual([call.author, call.committer], [app, app], JSON.stringify(call));
  }
});

it('records a failed codex review instead of naming the model', () => {
  const result = run({ failReview: true });
  const expected = "none (Codex rejected gpt-6-luna: The 'gpt-6-luna' model is not supported when using Codex with a ChatGPT account.; 2 of 2 calls failed, first on claude-opus-5-5: The 'claude-opus-5-5' model is not supported when using Codex with a ChatGPT account.)";
  assertFailed(result, 'review failed for 2 of 2 packets after publishing https://example.test/pr/1; review: ' + expected);
  assert.deepEqual(models(result).map(c => c.tool), ['codex', 'codex', 'claude', 'codex', 'claude']);
  assert.ok(body().includes('review: ' + expected + ';'), body());
  assert.doesNotMatch(body(), /review: gpt-6-luna;/);
  assert.ok(result.calls.some(c => isCall(c, 'gh', 'pr', 'create')));
  assert.match(result.stdout, /units: planned 3, done 3, rejected 0, no result 0, deferred 0; review: 0 of 2 calls ok\n/);
  assert.match(result.stdout, /WARNING: no review call succeeded; review: /);
});

it('names the review model with a failure count when some review calls fail', () => {
  const result = run({ crashReviewPackets: ['de-01'] });
  const expected = 'gpt-6-luna (1 of 2 calls failed, first on gpt-6-luna: stream disconnected)';
  assertFailed(result, 'review failed for 1 of 2 packets after publishing https://example.test/pr/1; review: ' + expected);
  assert.ok(!models(result).some(c => c.tool === 'claude'));
  assert.ok(body().includes('review: ' + expected + ';'), body());
  assert.match(result.stdout, /review: 1 of 2 calls ok/);
  assert.doesNotMatch(result.stdout, /WARNING: no review call succeeded/);
});

it('falls back to the exit status when a failed review logs no error', () => {
  const result = run({ silentReviewFailure: true });
  const expected = 'none (2 of 2 calls failed, first on gpt-6-luna: exit 3)';
  assertFailed(result, 'review failed for 2 of 2 packets after publishing https://example.test/pr/1; review: ' + expected);
  assert.ok(!models(result).some(c => c.tool === 'claude'));
  assert.ok(body().includes('review: ' + expected + ';'), body());
});

it.each(['pushFails', 'commentFails', 'createFails'])('reports failed publishing for %s', failure => {
  const result = run({ [failure]: true, pr: failure === 'commentFails' ? pr : undefined });
  const branch = result.calls.find(c => isCall(c, 'git', 'push')).args.at(-1);
  const reasons = {
    pushFails: `push to ${branch} failed`,
    commentFails: `comment on PR ${pr.number} failed`,
    createFails: `opening a PR for ${branch} failed`,
  };
  assertFailed(result, reasons[failure]);
});

it.each(['codex', 'claude'])('retains environment model overrides for %s', translator => {
  const result = run({ counts: [1] }, ['--translator', translator], { TRANSLATE_MODEL: 'env-model', TRANSLATE_REVIEW_MODEL: 'env-review' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(models(result).map(c => c.args[c.args.indexOf(translator === 'codex' ? '-m' : '--model') + 1]), ['env-model', 'env-review']);
});

it.each(gates)('commits before %s and publishes only attempts recorded when it fails', invalid => {
  const result = run({ invalid }, ['--no-review', '--base', 'stack']);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(models(result).length, 2);
  assert.ok(result.calls.findIndex(c => isCall(c, 'git', 'commit')) < result.calls.findIndex(c => isCall(c, 'node', 'scripts/' + invalid)));
  assert.equal(result.calls.find(c => isCall(c, 'node', 'scripts/' + invalid)).base, 'origin/stack');
  const gate = result.calls.findIndex(c => isCall(c, 'node', 'scripts/' + invalid));
  const reset = result.calls.findIndex(c => isCall(c, 'git', 'reset', '--hard', '--quiet', 'HEAD~1'));
  const commit = result.calls.findIndex(c => isCall(c, 'git', 'commit', '--quiet', '-m', 'docs(i18n): record failed translation attempts'));
  const push = result.calls.findIndex(c => isCall(c, 'git', 'push'));
  const create = result.calls.findIndex(c => isCall(c, 'gh', 'pr', 'create'));
  assert.ok(gate < reset && reset < commit && commit < push && push < create);
  assert.deepEqual(result.calls[reset + 1].args, ['add', 'i18n/translation-state.json']);
  assert.equal(result.calls[reset + 1].tool, 'git');
  assert.equal(fs.readFileSync(path.join(wt, 'i18n/translation-state.json'), 'utf8'), '{"failed":true}');
  assert.match(body(), /abc1234/);
  assertFailed(result, 'validation failed (commit abc1234); attempts recorded on ' + result.calls[push].args.at(-1));
});

it('comments on the open PR with attempts recorded after a gate failure', () => {
  const result = run({ pr, invalid: gates[0] });
  assertFailed(result, 'validation failed (commit abc1234); attempts recorded on ' + pr.headRefName);
  const push = result.calls.findIndex(c => isCall(c, 'git', 'push', pr.headRefName));
  const comment = result.calls.findIndex(c => isCall(c, 'gh', 'pr', 'comment', '42'));
  assert.ok(push >= 0 && comment > push);
  assert.ok(!result.calls.some(c => isCall(c, 'gh', 'pr', 'create')));
});

it('does not publish when a failing gate has no attempts recorded', () => {
  const result = run({ pr, noAttempts: true, invalid: gates[0] });
  assertFailed(result, 'validation failed (commit abc1234)');
  assert.ok(!result.calls.some(c => isCall(c, 'git', 'push') || isCall(c, 'gh', 'pr', 'comment') || isCall(c, 'gh', 'pr', 'create')));
  assert.equal(result.calls.filter(c => isCall(c, 'git', 'commit')).length, 1);
});

it('aborts a merge conflict and exits before installing or calling a model', () => {
  const result = run({ pr, conflict: true });
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.calls.some(c => isCall(c, 'git', 'merge', '--abort')));
  assert.match(result.stdout, /merge failed for PR 42/);
  assertFailed(result, `merge failed for PR ${pr.number} (${pr.url})`);
  assert.ok(!result.calls.some(c => c.tool === 'pnpm' || isCall(c, 'git', 'push')));
  assert.equal(models(result).length, 0);
});

it.each([
  { ...pr, headRefName: 'main' }, { ...pr, headRefName: 'stack' },
  { ...pr, headRefName: 'manual-translation' }, { ...pr, isCrossRepository: true },
])('ignores an unrelated or fork PR: %j', other => {
  const result = run({ pr: other }, ['--base', 'stack', '--no-review']);
  assert.equal(result.status, 0, result.stderr);
  const list = result.calls.find(c => isCall(c, 'gh', 'pr', 'list'));
  assert.equal(list.args[list.args.indexOf('--json') + 1], 'number,headRefName,url,isCrossRepository');
  const push = result.calls.find(c => isCall(c, 'git', 'push'));
  assert.match(push.args.at(-1), /^docs-translate\/\d{8}-\d{6}$/);
  assert.ok(!result.calls.some(c => isCall(c, 'git', 'merge') || isCall(c, 'gh', 'pr', 'comment')));
  assert.ok(result.calls.some(c => isCall(c, 'gh', 'pr', 'create')));
  assert.match(body(), /review: skipped;/);
});

it('reuses the first own translation PR after unrelated and fork PRs', () => {
  const result = run({ prs: [{ ...pr, number: 40, headRefName: 'manual' }, { ...pr, number: 41, isCrossRepository: true }, pr, { ...pr, number: 43 }] });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.calls.some(c => isCall(c, 'gh', 'pr', 'comment', '42')));
  assert.ok(!result.calls.some(c => isCall(c, 'gh', 'pr', 'create')));
});

it('rejects a bad lane name and a lane without --locale before any git call', () => {
  for (const lane of ['EU', '-eu', 'eu/asia', 'eu_asia', 'a'.repeat(32), '']) {
    const result = run({}, ['--lane', lane, '--locale', 'fr']);
    assertFailed(result, 'lane must be lowercase letters, digits and dashes', false);
    assert.ok(!result.calls.some(c => c.tool === 'git'));
  }
  const result = run({}, ['--lane', 'eu']);
  assertFailed(result, 'a lane needs --locale', false);
  assert.ok(!result.calls.some(c => c.tool === 'git'));
});

it('runs a lane in its own worktree, lock and branch, and opens a lane PR', () => {
  const laneWt = wt + '-eu';
  fs.cpSync(wt, laneWt, { recursive: true });
  const result = run({ lanes: ['eu'] }, ['--lane', 'eu', '--locale', 'fr', '--locale', 'de']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(models(result).length, 4);
  assert.ok(models(result).every(c => c.cwd === laneWt && c.args.includes(laneWt)));
  assert.ok(fs.existsSync(path.join(root, '.claude/docs-translate-eu.lock')));
  const checkout = result.calls.find(c => isCall(c, 'git', 'checkout', '-q', '-B'));
  assert.match(checkout.args[checkout.args.indexOf('-B') + 1], /^docs-translate\/lane-eu-/);
  const create = result.calls.find(c => isCall(c, 'gh', 'pr', 'create'));
  assert.match(create.args[create.args.indexOf('--title') + 1], / \(lane eu\)$/);
  assert.deepEqual(result.calls.find(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js')).args,
    ['scripts/docs-translation/worklist.js', '--out', '.translate/work', '--plan', '.translate/plan.json', '--locale', 'fr', '--locale', 'de', '--hold-rounds', 'main', '--max-units', '1500']);
});

it('reuses only its own lane PR', () => {
  fs.cpSync(wt, wt + '-eu', { recursive: true });
  const prs = [pr, { ...pr, number: 44, headRefName: 'docs-translate/lane-asia-20261109-120000' }, { ...pr, number: 45, headRefName: 'docs-translate/lane-eu-20261109-120000' }];
  const lane = run({ lanes: ['eu'], prs }, ['--lane', 'eu', '--locale', 'fr']);
  assert.equal(lane.status, 0, lane.stderr);
  assert.deepEqual(lane.calls.filter(c => isCall(c, 'gh', 'pr', 'comment')).map(c => c.args[2]), ['45']);
  assert.ok(!lane.calls.some(c => isCall(c, 'gh', 'pr', 'create')));
  const plain = run({ prs });
  assert.equal(plain.status, 0, plain.stderr);
  assert.deepEqual(plain.calls.filter(c => isCall(c, 'gh', 'pr', 'comment')).map(c => c.args[2]), ['42']);
  assert.ok(!plain.calls.some(c => isCall(c, 'gh', 'pr', 'create')));
  const fresh = run({ prs: prs.slice(1) });
  assert.equal(fresh.status, 0, fresh.stderr);
  assert.ok(fresh.calls.some(c => isCall(c, 'gh', 'pr', 'create')));
  assert.ok(!fresh.calls.some(c => isCall(c, 'gh', 'pr', 'comment')));
});

it('a lane picks only its own PR, never a lane whose name extends it', () => {
  fs.cpSync(wt, wt + '-a', { recursive: true });
  const prs = [
    { ...pr, number: 50, headRefName: 'docs-translate/lane-a-b-20261109-120000' },
    { ...pr, number: 51, headRefName: 'docs-translate/lane-a-20261109-120000' },
  ];
  const result = run({ lanes: ['a'], prs, counts: [] }, ['--lane', 'a', '--locale', 'fr']);
  assert.equal(result.status, 0, result.stderr);
  const checkout = result.calls.find(c => isCall(c, 'git', 'checkout', '-B'));
  assert.equal(checkout.args[checkout.args.indexOf('-B') + 1], prs[1].headRefName);
  assert.ok(!result.calls.some(c => isCall(c, 'git', 'checkout', prs[0].headRefName)));
});

it('refuses to push to the base and supports skipping review', () => {
  const result = run({ pr }, ['--base', pr.headRefName, '--no-review']);
  assertFailed(result, 'refusing to push to ' + pr.headRefName);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(models(result).length, 2);
  assert.ok(!result.calls.some(c => isCall(c, 'git', 'push')));
  assert.match(body(), /review: skipped;/);
  assert.match(result.stdout, /; review: skipped\n/);
  assert.doesNotMatch(result.stdout, /WARNING/);
});

it.each([{ refresh: ['i18n/de/page.mdx'] }, { record: true }])('publishes zero-unit refresh/state work without a model: %j', config => {
  const result = run({ counts: [], ...config });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(models(result).length, 0);
  assert.ok(result.calls.some(c => isCall(c, 'git', 'push')));
  assert.match(body(), /^Applied 0 of 0 planned units/);
  assert.match(body(), /review: skipped;/);
});

it('skips review without a results file and fails when nothing is accepted', () => {
  const result = run({ noResults: true });
  assertFailed(result, 'no translations accepted');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(models(result).length, 4);
  assert.match(result.stdout, /no translations accepted/);
  assert.ok(!result.calls.some(c => isCall(c, 'git', 'commit') || isCall(c, 'git', 'push')));
});

it('kills a hung call and its child process at the timeout', () => {
  const result = run({ counts: [1], hang: true });
  assertFailed(result, 'no translations accepted');
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /packet fr-01 failed or timed out/);
  assert.match(result.stdout, /no translations accepted/);
  assert.throws(() => process.kill(Number(fs.readFileSync(path.join(root, 'child.pid'))), 0), { code: 'ESRCH' });
});

it('exits safely while another run holds the real lock', () => {
  fs.writeFileSync(path.join(root, 'config.json'), '{}');
  fs.writeFileSync(callsFile, '');
  const locked = spawnSync('/bin/bash', ['-c', 'exec 9>"$1"; /usr/bin/lockf -s -t 0 9; /bin/bash "$2" 9>&-', 'test', path.join(root, '.claude/docs-translate.lock'), copy], { env, encoding: 'utf8', timeout: 20000 });
  assert.ifError(locked.error);
  assert.equal(locked.status, 0, locked.stderr);
  assert.match(locked.stdout, /already running/);
  assert.ok(!readCalls().some(c => isCall(c, 'git', 'reset') || ['codex', 'claude'].includes(c.tool)));
  assert.ok(fs.existsSync(path.join(root, '.claude/docs-translate.lock')));
});

it('exits safely while another run holds the same lane lock', () => {
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({ lanes: ['eu'] }));
  fs.writeFileSync(callsFile, '');
  const locked = spawnSync('/bin/bash', ['-c', 'exec 9>"$1"; /usr/bin/lockf -s -t 0 9; /bin/bash "$2" --lane eu --locale fr 9>&-', 'test', path.join(root, '.claude/docs-translate-eu.lock'), copy], { env, encoding: 'utf8', timeout: 20000 });
  assert.ifError(locked.error);
  assert.equal(locked.status, 0, locked.stderr);
  assert.match(locked.stdout, /already running/);
  assert.ok(!readCalls().some(c => isCall(c, 'git', 'reset') || ['codex', 'claude'].includes(c.tool)));
  assert.ok(fs.existsSync(path.join(root, '.claude/docs-translate-eu.lock')));
});

it("the setup lock is not any lane's lock", () => {
  fs.cpSync(wt, wt + '-setup', { recursive: true });
  const result = run({ lanes: ['setup'], counts: [] }, ['--lane', 'setup', '--locale', 'fr']);
  assert.equal(result.status, 0, result.stderr);
  const setupLock = path.join(root, '.claude/docs-translate.setup.lock');
  assert.ok(fs.existsSync(setupLock));
  const locked = spawnSync('/bin/bash', ['-c', 'exec 9>"$1"; /usr/bin/lockf -s -t 0 9 || exit; /bin/bash "$2" --lane setup --locale fr 9>&- & lane_pid=$!; sleep 1; exec 9>&-; wait "$lane_pid"', 'test', setupLock, copy], { env, encoding: 'utf8', timeout: 5000 });
  assert.ifError(locked.error);
  assert.equal(locked.status, 0, locked.stderr);
  assert.doesNotMatch(locked.stdout + locked.stderr, /already running/);
});

it('takes the shared setup lock around install and the worklist', () => {
  const open = source.indexOf('exec 8>"$REPO_ROOT/.claude/docs-translate.setup.lock"');
  const lock = source.indexOf('/usr/bin/lockf -s -t 1800 8');
  const install = source.indexOf('pnpm install');
  const worklist = source.indexOf('SUMMARY=$(node scripts/docs-translation/worklist.js');
  const release = source.indexOf('exec 8>&-');
  const model = source.indexOf('run_with_timeout "');
  assert.ok(open >= 0 && open < lock && lock < install && install < worklist && worklist < release && release < model);
});

it('keeps a caller-chosen gh ahead of the fallback directories', () => {
  const line = source.match(/^PATH=.*$/m)[0];
  const shimDir = path.join(root, 'path-case/shim');
  const homeDir = path.join(root, 'path-case/home');
  for (const dir of [shimDir, path.join(homeDir, '.local/bin')]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'gh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  }
  const result = spawnSync('/bin/bash', ['-c', line + '\ncommand -v gh'], {
    env: { PATH: shimDir + ':/usr/bin:/bin', HOME: homeDir }, encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), path.join(shimDir, 'gh'));
});

it('falls back to the fixed directories when the caller PATH has no gh', () => {
  const line = source.match(/^PATH=.*$/m)[0];
  const homeDir = path.join(root, 'fallback-case/home');
  fs.mkdirSync(path.join(homeDir, '.local/bin'), { recursive: true });
  fs.writeFileSync(path.join(homeDir, '.local/bin/gh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const result = spawnSync('/bin/bash', ['-c', line + '\ncommand -v gh'], {
    env: { PATH: '/usr/bin:/bin', HOME: homeDir }, encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(['/opt/homebrew/bin/gh', path.join(homeDir, '.local/bin/gh')].includes(result.stdout.trim()));
});

it('passes repeated --first paths to the worklist on a dry run', () => {
  const result = run({ counts: [] }, ['--dry-run', '--first', 'versioned_docs/version-1.x/error-codes/AUTH131.mdx', '--first', 'versioned_docs/version-1.x/support']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls.find(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js')).args,
    ['scripts/docs-translation/worklist.js', '--out', '.translate/work', '--plan', '.translate/plan.json', '--first', 'versioned_docs/version-1.x/error-codes/AUTH131.mdx', '--first', 'versioned_docs/version-1.x/support', '--hold-rounds', 'main', '--max-units', '1500']);
});

it('passes --hold-rounds with the default base to the worklist on a dry run', () => {
  const result = run({ counts: [] }, ['--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls.find(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js')).args,
    ['scripts/docs-translation/worklist.js', '--out', '.translate/work', '--plan', '.translate/plan.json', '--hold-rounds', 'main', '--max-units', '1500']);
});

it('passes no --hold-rounds to the worklist on a dry run based on an i18n round', () => {
  const result = run({ counts: [] }, ['--dry-run', '--base', 'i18n-round/2x-r9']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls.find(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js')).args,
    ['scripts/docs-translation/worklist.js', '--out', '.translate/work', '--plan', '.translate/plan.json', '--max-units', '1500']);
});

it('passes --retry-quarantined to the worklist on a dry run', () => {
  const result = run({ counts: [] }, ['--dry-run', '--retry-quarantined', '--locale', 'ar']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls.find(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js')).args,
    ['scripts/docs-translation/worklist.js', '--out', '.translate/work', '--plan', '.translate/plan.json', '--retry-quarantined', '--locale', 'ar', '--hold-rounds', 'main', '--max-units', '1500']);
});

it('retries a packet without results once, split in half by files', () => {
  const result = run({ fail: true, packetFiles: 3 });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['de-01', 'de-01-a', 'de-01-a', 'de-01-b', 'de-01-b', 'fr-01', 'fr-01']);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  const half = name => Object.keys(JSON.parse(fs.readFileSync(path.join(wt, '.translate/work/' + name + '.json'), 'utf8')).files);
  assert.deepEqual(half('de-01-a'), ['i18n/de/p0.mdx', 'i18n/de/p1.mdx']);
  assert.deepEqual(half('de-01-b'), ['i18n/de/p2.mdx']);
  assert.match(result.stdout, /packet de-01 had no results; retrying as de-01-a\n/);
});

it('does not split a half that also writes no results', () => {
  const result = run({ noResults: true, packetFiles: 2, counts: [1], packets: ['fr-01'] });
  assertFailed(result, 'no translations accepted');
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['fr-01', 'fr-01-a', 'fr-01-b']);
  assert.match(result.stdout, /units: planned 1, done 0, rejected 0, no result 0, deferred 0; review: skipped\n/);
});

it('splits a single-file packet without results by its units', () => {
  const result = run({ counts: [1], packets: ['es-01'], packetFiles: 1, packetUnits: 5, failPackets: ['es-01'] });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['es-01', 'es-01-a', 'es-01-a', 'es-01-b', 'es-01-b']);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  const half = name => JSON.parse(fs.readFileSync(path.join(wt, '.translate/work/' + name + '.json'), 'utf8')).files;
  assert.deepEqual(Object.keys(half('es-01-a')), ['i18n/es/p0.mdx']);
  assert.deepEqual(Object.keys(half('es-01-b')), ['i18n/es/p0.mdx']);
  assert.deepEqual(Object.keys(half('es-01-a')['i18n/es/p0.mdx'].units), ['u0', 'u1', 'u2']);
  assert.deepEqual(Object.keys(half('es-01-b')['i18n/es/p0.mdx'].units), ['u3', 'u4']);
  assert.match(result.stdout, /packet es-01 had no results; retrying as es-01-a\n/);
});

it('splits a single-file half without results once more by units, and no further', () => {
  const result = run({ counts: [1], packets: ['es-01'], packetFiles: 2, packetUnits: 4, failPackets: ['es-01', 'es-01-a', 'es-01-a-a'] });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['es-01', 'es-01-a', 'es-01-a-a', 'es-01-a-b', 'es-01-a-b', 'es-01-b', 'es-01-b']);
  const quarter = name => JSON.parse(fs.readFileSync(path.join(wt, '.translate/work/' + name + '.json'), 'utf8')).files;
  assert.deepEqual(Object.keys(quarter('es-01-a-a')['i18n/es/p0.mdx'].units), ['u0', 'u1']);
  assert.deepEqual(Object.keys(quarter('es-01-a-b')['i18n/es/p0.mdx'].units), ['u2', 'u3']);
  assert.match(result.stdout, /packet es-01-a had no results; retrying as es-01-a-a\n/);
});

it('splits a multi-file packet by units across files, and a failing multi-file half once more', () => {
  const result = run({ counts: [1], packets: ['es-01'], packetFiles: 3, packetUnits: 3, failPackets: ['es-01', 'es-01-a', 'es-01-a-a'] });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['es-01', 'es-01-a', 'es-01-a-a', 'es-01-a-b', 'es-01-a-b', 'es-01-b', 'es-01-b']);
  const packet = name => JSON.parse(fs.readFileSync(path.join(wt, '.translate/work/' + name + '.json'), 'utf8'));
  const units = name => Object.fromEntries(Object.entries(packet(name).files).map(([file, entry]) => [file, Object.keys(entry.units)]));
  assert.deepEqual(units('es-01-a'), {
    'i18n/es/p0.mdx': ['u0', 'u1', 'u2'],
    'i18n/es/p1.mdx': ['u0', 'u1'],
  });
  assert.deepEqual(units('es-01-b'), {
    'i18n/es/p1.mdx': ['u2'],
    'i18n/es/p2.mdx': ['u0', 'u1', 'u2'],
  });
  assert.deepEqual(units('es-01-a-a'), { 'i18n/es/p0.mdx': ['u0', 'u1', 'u2'] });
  assert.deepEqual(units('es-01-a-b'), { 'i18n/es/p1.mdx': ['u0', 'u1'] });
  assert.ok(!Object.hasOwn(packet('es-01-a'), 'counts'));
  assert.equal(packet('es-01-a').locale, 'es');
  assert.match(result.stdout, /packet es-01 had no results; retrying as es-01-a\n/);
  assert.match(result.stdout, /packet es-01-a had no results; retrying as es-01-a-a\n/);
});

it('discards an empty results file and retries the packet split in half', () => {
  const result = run({ counts: [1], packets: ['es-01'], packetFiles: 1, packetUnits: 5, emptyPackets: ['es-01'] });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['es-01', 'es-01-a', 'es-01-a', 'es-01-b', 'es-01-b']);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  assert.match(result.stdout, /packet es-01 wrote no translations; discarding its results\n/);
  assert.match(result.stdout, /packet es-01 had no results; retrying as es-01-a\n/);
  assert.ok(!fs.existsSync(path.join(wt, '.translate/results/es-01.json')));
});

it('discards a results file whose units are all null or blank', () => {
  const result = run({ counts: [1], packets: ['es-01'], packetFiles: 1, packetUnits: 5, blankPackets: ['es-01'] });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['es-01', 'es-01-a', 'es-01-a', 'es-01-b', 'es-01-b']);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  assert.match(result.stdout, /packet es-01 wrote no translations; discarding its results\n/);
  assert.match(result.stdout, /packet es-01 had no results; retrying as es-01-a\n/);
  assert.ok(!fs.existsSync(path.join(wt, '.translate/results/es-01.json')));
});

it('discards results whose locale does not match the packet', () => {
  const result = run({ counts: [1], packets: ['es-01'], packetFiles: 1, packetUnits: 5, wrongLocalePackets: ['es-01'] });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['es-01', 'es-01-a', 'es-01-a', 'es-01-b', 'es-01-b']);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  assert.match(result.stdout, /packet es-01 wrote no translations; discarding its results\n/);
  assert.match(result.stdout, /packet es-01 had no results; retrying as es-01-a\n/);
  assert.ok(!fs.existsSync(path.join(wt, '.translate/results/es-01.json')));
});

it('discards results that name no unit of the packet', () => {
  const result = run({ counts: [1], packets: ['es-01'], packetFiles: 1, packetUnits: 5, strayPackets: ['es-01'] });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['es-01', 'es-01-a', 'es-01-a', 'es-01-b', 'es-01-b']);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  assert.match(result.stdout, /packet es-01 wrote no translations; discarding its results\n/);
  assert.match(result.stdout, /packet es-01 had no results; retrying as es-01-a\n/);
  assert.ok(!fs.existsSync(path.join(wt, '.translate/results/es-01.json')));
});

it('discards results that the review leaves empty', () => {
  const result = run({ counts: [1], packets: ['fr-01'], packetFiles: 2, emptyReviewPackets: ['fr-01'] });
  assert.equal(result.status, 0, result.stderr);
  const prompts = result.calls.filter(c => c.tool === 'prompt').map(c => c.prompt);
  assert.deepEqual(prompts.map(p => p.match(/work\/([^\s]+)\.json/)[1]), ['fr-01', 'fr-01', 'fr-01-a', 'fr-01-a', 'fr-01-b', 'fr-01-b']);
  assert.deepEqual(prompts.map(p => p.split('\n')[0]), ['TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW', 'TRANSLATE', 'REVIEW']);
  assert.match(result.stdout, /packet fr-01 wrote no translations; discarding its results\n/);
});

it('adds the first.txt pages after CLI --first paths', () => {
  const file = path.join(wt, 'scripts/docs-translation/first.txt');
  fs.writeFileSync(file, '# comment\n\nversioned_docs/a.mdx\nversioned_docs/b');
  try {
    const result = run({ counts: [] }, ['--dry-run', '--first', 'cli.mdx']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.calls.find(c => isCall(c, 'node', 'scripts/docs-translation/worklist.js')).args,
      ['scripts/docs-translation/worklist.js', '--out', '.translate/work', '--plan', '.translate/plan.json', '--first', 'cli.mdx', '--first', 'versioned_docs/a.mdx', '--first', 'versioned_docs/b', '--hold-rounds', 'main', '--max-units', '1500']);
  } finally {
    fs.rmSync(file);
  }
});
});
