---
description: "Fill missing WCPOS docs translations and open or update the docs-translate PR"
argument-hint: "[--dry-run] [--lane X --locale L...] [--locale L]... [--translator codex|claude] [--model M] [--max-units N]"
---

Run the local docs translation pipeline.

```bash
scripts/translate-docs-local.sh $ARGUMENTS
```

The script decides deterministically whether there is anything to do, so do not
translate docs yourself in this session. It works in its own worktree
(`.claude/worktrees/docs-translate`) and never touches this checkout.

1. Run the command from the repository root. With no work it exits 0 after
   "nothing to translate", and there is nothing more to do.
2. Otherwise it delegates each packet to the chosen model CLI (default: Codex
   `gpt-6-luna`, reviewed by `gpt-6-luna`; `--translator claude` uses Claude Sonnet
   for both), applies the results through `scripts/docs-translation/apply.js`,
   commits and validates, then pushes and opens a PR labelled `docs-translate`
   (or comments on the open one). Refresh and state-only work needs no model call.
   When Codex rejects the review model, the review falls back to Claude Opus 5.5
   (`claude-opus-5-5`) on the pool lane for the rest of the run.
3. Report back with the PR URL, the applied/rejected/warning counts from the script's
   output, and any rejected units. Rejected units stay untranslated and are
   retried on the next run.
   When `app_messages_parked.count` in the script's output is above 0, also on a run
   with nothing to translate, the report and the fd-note give the count and every file
   in `app_messages_parked.files` by name: those pages stay stale until someone acts.
   When the output has an `app texts: refreshed` or `app texts: NOT refreshed` line, the
   report and the fd-note quote it. After a refresh the existing pages may still carry
   the older texts; `node scripts/build-app-messages.js --report` lists them.
4. On a non-zero exit, show the last 30 lines of output and the packet logs in
   `.claude/worktrees/docs-translate/.translate/logs/`. Do not rerun more than once.
   When a review failed, the non-zero exit comes after the PR was published; report
   the PR URL and the `review:` part of the `FAILED:` line.

Use `--dry-run` to see the work summary without calling a model.

To run several locale groups at once, give each run its own `--lane <name>` with
its `--locale` list (a lane requires `--locale`). Each lane gets its own worktree
(`.claude/worktrees/docs-translate-<lane>`), lock and PR on branch
`docs-translate/lane-<lane>-<stamp>`, so lanes never share a PR with each other or
with the unlaned run. Four lanes of two or three locales ran in about 28 minutes
with 1,500 units each (2026-11-09, PRs #869-#872). Every lane PR touches
`i18n/translation-state.json`, so lane PRs merge one at a time, rebasing between.
