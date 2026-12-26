#!/bin/bash
set -euo pipefail

DEFAULT_TRANSLATOR=codex # Local subscription CLI used for translation and review.
CODEX_MODEL=gpt-6-luna # Codex translate pass, mechanical tier.
CLAUDE_MODEL=sonnet # Default model for Claude.
CODEX_REVIEW_MODEL=gpt-6-luna # Default model for Codex review pass; gpt-6-sol is refused on this ChatGPT account (docs#543).
CLAUDE_REVIEW_MODEL=sonnet # Default model for Claude review pass.
FALLBACK_REVIEW_MODEL=claude-opus-5-5 # Reviews on the TeamClaude pool lane when Codex rejects the review model (route-hold 2026-10-23: gpt-6-sol and gpt-6-astra rejected).
POOL_SETTINGS='{"env":{"ANTHROPIC_BASE_URL":"http://127.0.0.1:3456"}}' # TeamClaude pool lane, as ~/.claude/bin/project-session.sh launches pool helpers.
DEFAULT_EFFORT=medium # Codex reasoning effort.
MAX_UNITS=1500 # Units per run; the rest waits for the next run.
CALL_TIMEOUT=1800 # Seconds allowed for each translation or review call.
CODEX_TOOL_OUTPUT_TOKENS=25000 # Codex tool-output cap per call; the machine default (2000) truncates packets and Luna declines them (#526).
GIT_APP_NAME='wcpos-mini[bot]' # Commits are the machine's GitHub App, never the caller's git identity (docs#546 carried Paul's name).
GIT_APP_EMAIL='336269863+wcpos-mini[bot]@users.noreply.github.com' # The App's noreply address, as GitHub records it on machine commits.
APP_MESSAGES=scripts/docs-translation/app-messages.json # The app's own texts, which translations must quote.
APP_VERSION_FILE=packages/core/src/contexts/translations/translation-version.json # In wcpos/monorepo: the tag of wcpos/translations the app loads.

log() { printf '[translate-docs-local] %s\n' "$*"; }
fail() {
  log "FAILED: $*${WT+ (worktree: $WT, logs: $WT/.translate/logs)}"
  log "FAILED: $*${WT+ (worktree: $WT, logs: $WT/.translate/logs)}" >&2
  exit 1
}
trap 'fail "unexpected error at line $LINENO"' ERR
TRANSLATOR=${TRANSLATE_TRANSLATOR:-$DEFAULT_TRANSLATOR}
MODEL=${TRANSLATE_MODEL:-}
REVIEW_MODEL=${TRANSLATE_REVIEW_MODEL:-}
EFFORT=${TRANSLATE_EFFORT:-$DEFAULT_EFFORT}
BASE=main
DRY_RUN=0
REVIEW=1
LANE=
HAS_LOCALE=0
WORKLIST_ARGS=(--out .translate/work --plan .translate/plan.json)
ORIGINAL_ARGS=("$@")
while [ "$#" -gt 0 ]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    --no-review) REVIEW=0; shift ;;
    --base) BASE=$2; shift 2 ;;
    --lane)
      LANE=${2:-}
      [[ "$LANE" =~ ^[a-z0-9][a-z0-9-]{0,30}$ ]] || fail "lane must be lowercase letters, digits and dashes"
      shift 2 ;;
    --locale) HAS_LOCALE=1; WORKLIST_ARGS+=(--locale "$2"); shift 2 ;;
    --first) WORKLIST_ARGS+=(--first "$2"); shift 2 ;;
    --retry-quarantined) WORKLIST_ARGS+=(--retry-quarantined); shift ;;
    --translator) TRANSLATOR=$2; shift 2 ;;
    --model) MODEL=$2; shift 2 ;;
    --review-model) REVIEW_MODEL=$2; shift 2 ;;
    --effort) EFFORT=$2; shift 2 ;;
    --max-units) MAX_UNITS=$2; shift 2 ;;
    *) log "FAILED: unknown argument: $1"; log "FAILED: unknown argument: $1" >&2; exit 1 ;;
  esac
done
if [ -n "$LANE" ] && [ "$HAS_LOCALE" -eq 0 ]; then fail "a lane needs --locale"; fi
case "$TRANSLATOR" in
  codex) MODEL=${MODEL:-$CODEX_MODEL}; REVIEW_MODEL=${REVIEW_MODEL:-$CODEX_REVIEW_MODEL} ;;
  claude) MODEL=${MODEL:-$CLAUDE_MODEL}; REVIEW_MODEL=${REVIEW_MODEL:-$CLAUDE_REVIEW_MODEL} ;;
  *) log "FAILED: unknown translator: $TRANSLATOR"; log "FAILED: unknown translator: $TRANSLATOR" >&2; exit 1 ;;
esac
case "$MAX_UNITS" in
  ''|*[!0-9]*) log "FAILED: max-units must be a positive integer"; log "FAILED: max-units must be a positive integer" >&2; exit 1 ;;
esac
if [ "$MAX_UNITS" -eq 0 ]; then log "FAILED: max-units must be positive"; log "FAILED: max-units must be positive" >&2; exit 1; fi
# Fallbacks go after the caller's PATH so a caller-chosen gh (the machine's credential shim) is never shadowed.
PATH=$PATH:/opt/homebrew/bin:$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin
export PATH
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_ROOT=${TRANSLATE_REPO_ROOT:-}
if [ -z "$REPO_ROOT" ]; then
  COMMON_DIR=$(git -C "$SCRIPT_DIR" rev-parse --path-format=absolute --git-common-dir)
  REPO_ROOT=$(dirname "$COMMON_DIR")
fi
git -C "$REPO_ROOT" fetch --quiet --prune origin
if [ -z "${TRANSLATE_LOCAL_REEXEC+x}" ]; then
  UPDATE=$(mktemp)
  if ! git -C "$REPO_ROOT" show "origin/$BASE:scripts/translate-docs-local.sh" >"$UPDATE" 2>/dev/null; then
    cp "$0" "$UPDATE"
  fi
  # Always use a private copy so mid-run edits cannot corrupt Bash's incremental reads.
  TRANSLATE_LOCAL_REEXEC=1 TRANSLATE_REPO_ROOT="$REPO_ROOT" exec /bin/bash "$UPDATE" ${ORIGINAL_ARGS[@]+"${ORIGINAL_ARGS[@]}"}
fi
mkdir -p "$REPO_ROOT/.claude"
LOCK="$REPO_ROOT/.claude/docs-translate${LANE:+-$LANE}.lock"
exec 9>"$LOCK"
if ! /usr/bin/lockf -s -t 0 9; then log "already running"; exit 0; fi

WT="$REPO_ROOT/.claude/worktrees/docs-translate${LANE:+-$LANE}"
if ! git -C "$REPO_ROOT" worktree list --porcelain | grep -Fxq "worktree $WT"; then
  git -C "$REPO_ROOT" worktree add --detach "$WT" "origin/$BASE"
fi
cd "$WT"
export GIT_AUTHOR_NAME=$GIT_APP_NAME GIT_AUTHOR_EMAIL=$GIT_APP_EMAIL GIT_COMMITTER_NAME=$GIT_APP_NAME GIT_COMMITTER_EMAIL=$GIT_APP_EMAIL
git reset --hard --quiet
git clean -fdq
rm -rf .translate
PR_FILTER='map(select(.isCrossRepository == false and (.headRefName | startswith("docs-translate/") and (startswith("docs-translate/lane-") | not)))) | .[0] // empty'
if [ -n "$LANE" ]; then PR_FILTER="map(select(.isCrossRepository == false and (.headRefName | test(\"^docs-translate/lane-$LANE-[0-9]{8}-[0-9]{6}$\")))) | .[0] // empty"; fi
PR=$(gh pr list -R wcpos/docs --state open --base "$BASE" --label docs-translate --json number,headRefName,url,isCrossRepository --jq "$PR_FILTER")
if [ -n "$PR" ]; then
  BRANCH=$(printf '%s' "$PR" | jq -r .headRefName)
  PR_NUMBER=$(printf '%s' "$PR" | jq -r .number)
  PR_URL=$(printf '%s' "$PR" | jq -r .url)
  git checkout -q -B "$BRANCH" "origin/$BRANCH"
  if ! git merge -q --no-edit "origin/$BASE"; then
    git merge --abort
    fail "merge failed for PR $PR_NUMBER ($PR_URL)"
  fi
else
  BRANCH="docs-translate/${LANE:+lane-$LANE-}$(date -u +%Y%m%d-%H%M%S)"
  git checkout -q -B "$BRANCH" "origin/$BASE"
fi
APP_TEXTS_NOTE=
# Brings app-messages.json to the texts of the newest released app. A failure is only reported: the run goes on with the committed file.
# The refresh is staged, so it goes out with the translations commit; a run without one drops it and the next run does it again.
refresh_app_texts() {
  local ours release version order problem='' text=''
  ours=$(jq -r .tag "$APP_MESSAGES") || ours=unknown
  # v2. is the app the version-2.x pages describe; monorepo also releases 1.11.x, and lists releases by date.
  if ! release=$(gh release list -R wcpos/monorepo --exclude-drafts --exclude-pre-releases --limit 100 --json tagName \
      --jq '[.[].tagName | select(test("^v2\\.[0-9]+\\.[0-9]+$"))] | max_by(.[1:] | split(".") | map(tonumber)) // empty'); then
    problem='the release list could not be read'
  elif [ -z "$release" ]; then problem='no v2 release found'
  # Read at the release tag: on a branch the file is ahead of the released app.
  elif ! version=$(gh api -H 'Accept: application/vnd.github.raw+json' "repos/wcpos/monorepo/contents/$APP_VERSION_FILE?ref=refs/tags/$release" | jq -r .version); then
    problem="the texts version of app $release could not be read"
  elif ! [[ "$version" =~ ^[0-9]{4}\.[0-9]+\.[0-9]+$ ]]; then problem="app $release names no valid texts version"
  elif ! order=$(jq -nr --arg app "$version" --arg ours "$ours" '[$app, $ours | split(".") | map(tonumber)]
      | if .[0] == .[1] then "same" elif .[0] < .[1] then "older" else "newer" end'); then
    problem="$version could not be compared with $ours"
  elif [ "$order" = same ]; then text="$ours, as in app $release"
  # Never back to older texts: the docs already use the labels of the newer ones.
  elif [ "$order" = older ]; then text="kept $ours; app $release has the older $version"
  elif ! node scripts/build-app-messages.js "$version" >/dev/null || ! git add "$APP_MESSAGES"; then
    problem="the texts of $version could not be built"
    git checkout -- "$APP_MESSAGES" || true # In case the write itself broke off.
  else
    text="refreshed from $ours to $version (app $release)"
    APP_TEXTS_NOTE="app texts: $text"
  fi
  if [ -n "$problem" ]; then
    text="NOT refreshed ($problem); using $ours"
    APP_TEXTS_NOTE="app texts: $text"
  fi
  log "app texts: $text"
}
exec 8>"$REPO_ROOT/.claude/docs-translate.setup.lock"
/usr/bin/lockf -s -t 1800 8 || fail "setup lock timed out"
pnpm install --prefer-offline --silent
pnpm write-translations --locale en >/dev/null
node scripts/sync-translations.js --clean >/dev/null
# A dry run prints one JSON line, and its counts do not depend on the app's texts.
if [ "$DRY_RUN" -eq 0 ]; then refresh_app_texts; fi
# Pages in first.txt go ahead of the backlog on every run.
if [ -f scripts/docs-translation/first.txt ]; then
  while IFS= read -r FIRST || [ -n "$FIRST" ]; do
    case "$FIRST" in ''|'#'*) ;; *) WORKLIST_ARGS+=(--first "$FIRST") ;; esac
  done < scripts/docs-translation/first.txt
fi
# Pages an open i18n-round branch has translated wait until that round merges; a round's own run takes them.
case "$BASE" in i18n-round/*) ;; *) WORKLIST_ARGS+=(--hold-rounds "$BASE") ;; esac
SUMMARY=$(node scripts/docs-translation/worklist.js "${WORKLIST_ARGS[@]}" --max-units "$MAX_UNITS")
exec 8>&-
PLAN_SUM=$(shasum -a 256 .translate/plan.json | cut -d' ' -f1)
git add -A i18n
TOTAL=$(printf '%s' "$SUMMARY" | jq -r .total)
if [ "$DRY_RUN" -eq 1 ]; then printf '%s\n' "$SUMMARY"; exit 0; fi

run_with_timeout() {
  local pid watchdog status=0
  set -m
  "$@" &
  pid=$!
  ( sleep "$CALL_TIMEOUT"; kill -KILL -- "-$pid" 2>/dev/null || true ) &
  watchdog=$!
  set +m
  wait "$pid" || status=$?
  kill -KILL -- "-$watchdog" 2>/dev/null || true
  wait "$watchdog" 2>/dev/null || true
  return "$status"
}
if [ "$TRANSLATOR" = codex ]; then
  COMMAND=(codex exec -m "$MODEL" -c "model_reasoning_effort=\"$EFFORT\"" -c 'approval_policy="never"' -c "tool_output_token_limit=$CODEX_TOOL_OUTPUT_TOKENS" -s workspace-write -C "$WT" -)
  REVIEW_COMMAND=(codex exec -m "$REVIEW_MODEL" -c "model_reasoning_effort=\"$EFFORT\"" -c 'approval_policy="never"' -c "tool_output_token_limit=$CODEX_TOOL_OUTPUT_TOKENS" -s workspace-write -C "$WT" -)
  FALLBACK_REVIEW_COMMAND=(claude -p --model "$FALLBACK_REVIEW_MODEL" --settings "$POOL_SETTINGS" --permission-mode acceptEdits --allowedTools "Read,Write,Glob,Grep")
else
  COMMAND=(claude -p --model "$MODEL" --permission-mode acceptEdits --allowedTools "Read,Write,Glob,Grep")
  REVIEW_COMMAND=(claude -p --model "$REVIEW_MODEL" --permission-mode acceptEdits --allowedTools "Read,Write,Glob,Grep")
fi
mkdir -p .translate/results .translate/logs
REVIEW_CALLS=0
REVIEW_OK=0
CODEX_REVIEW_OK=0
FALLBACK_REVIEW_OK=0
REVIEW_REJECTED=
REVIEW_ERROR=
REVIEW_ERROR_MODEL=
discard_empty_results() { # $1 = packet name; deletes a results file with no non-blank translation that apply.js would read
  local file=".translate/results/$1.json"
  [ -f "$file" ] || return 0
  if ! jq -e --slurpfile work ".translate/work/$1.json" '. as $r | $work[0] as $w
    | $r.locale == $w.locale
      and ([$w.files | to_entries[] | .key as $t | .value.units | keys[] as $id
            | $r.files[$t]? | objects | .[$id] | strings | select(test("\\S"))] | length > 0)
  ' "$file" >/dev/null 2>&1; then
    log "packet $1 wrote no translations; discarding its results"
    rm -f "$file"
  fi
}
review_error() { # $1 = review log, $2 = exit status; prints why the call failed, one line of at most 160 chars
  local reason
  reason=$(sed -n '/"message":"/{s/.*"message":"\([^"]*\)".*/\1/p;q;}' "$1" 2>/dev/null || true)
  [ -n "$reason" ] || reason=$(grep -m 1 -i error "$1" 2>/dev/null || true)
  [ -n "$reason" ] || reason="exit $2"
  reason=${reason//$'\r'/}
  printf '%s\n' "${reason:0:160}"
}
model_rejected() { # $1 = review log; true when Codex refused the model itself
  grep -q -e model_not_found -e 'model is not supported' "$1" 2>/dev/null
}
translate_packet() { # $1 = packet name; reviewed only when the translator wrote a results file
  local status
  cat scripts/docs-translation/translate-prompt.md > .translate/prompt
  printf '\n- .translate/work/%s.json -> .translate/results/%s.json\n' "$1" "$1" >> .translate/prompt
  if ! run_with_timeout "${COMMAND[@]}" < .translate/prompt > ".translate/logs/$1.log" 2>&1; then
    log "packet $1 failed or timed out; continuing"
  fi
  discard_empty_results "$1"
  if [ "$REVIEW" -eq 1 ] && [ -f ".translate/results/$1.json" ]; then
    cat scripts/docs-translation/review-prompt.md > .translate/prompt
    printf '\n- .translate/work/%s.json -> .translate/results/%s.json\n' "$1" "$1" >> .translate/prompt
    REVIEW_CALLS=$((REVIEW_CALLS + 1))
    if [ -z "$REVIEW_REJECTED" ]; then
      if run_with_timeout "${REVIEW_COMMAND[@]}" < .translate/prompt > ".translate/logs/review-$1.log" 2>&1; then
        REVIEW_OK=$((REVIEW_OK + 1))
        CODEX_REVIEW_OK=$((CODEX_REVIEW_OK + 1))
      else
        status=$?
        if [ "$TRANSLATOR" = codex ] && model_rejected ".translate/logs/review-$1.log"; then
          REVIEW_REJECTED=$(review_error ".translate/logs/review-$1.log" "$status")
          log "review model $REVIEW_MODEL rejected by Codex ($REVIEW_REJECTED); reviewing with $FALLBACK_REVIEW_MODEL on the pool lane for the rest of this run"
        else
          log "review $1 failed or timed out; continuing"
          if [ -z "$REVIEW_ERROR" ]; then
            REVIEW_ERROR=$(review_error ".translate/logs/review-$1.log" "$status")
            REVIEW_ERROR_MODEL=$REVIEW_MODEL
          fi
        fi
      fi
    fi
    if [ -n "$REVIEW_REJECTED" ]; then
      if run_with_timeout "${FALLBACK_REVIEW_COMMAND[@]}" < .translate/prompt > ".translate/logs/review-$1-fallback.log" 2>&1; then
        REVIEW_OK=$((REVIEW_OK + 1))
        FALLBACK_REVIEW_OK=$((FALLBACK_REVIEW_OK + 1))
      else
        status=$?
        log "review $1 failed or timed out; continuing"
        if [ -z "$REVIEW_ERROR" ]; then
          REVIEW_ERROR=$(review_error ".translate/logs/review-$1-fallback.log" "$status")
          REVIEW_ERROR_MODEL=$FALLBACK_REVIEW_MODEL
        fi
      fi
    fi
    discard_empty_results "$1"
  fi
}
split_packet() { # $1 = packet name; halves units across files (files if fewer than two units), writing <name>-a/-b and printing each name written
  local count half side
  count=$(jq '.files // {} | length' ".translate/work/$1.json")
  if jq -e '[.files[]?.units | length] | add >= 2' ".translate/work/$1.json" >/dev/null; then
    half=$(jq '[.files[].units | length] | add | (. + 1) / 2 | floor' ".translate/work/$1.json")
    for side in a b; do
      jq --argjson h "$half" --arg side "$side" '
        [.files | to_entries[] as $file | $file.value.units | to_entries[] | {file: $file.key, key, value}] as $units |
        (if $side == "a" then $units[:$h] else $units[$h:] end) as $part |
        .files as $files |
        .files = (reduce $part[] as $unit ({};
          .[$unit.file] //= ($files[$unit.file] + {units: {}}) |
          .[$unit.file].units[$unit.key] = $unit.value)) | del(.counts)
      ' ".translate/work/$1.json" > ".translate/work/$1-$side.json"
    done
    printf '%s\n' "$1-a" "$1-b"
    return
  fi
  half=$(( (count + 1) / 2 ))
  if [ "$count" -gt 0 ]; then
    jq --argjson h "$half" '.files |= (to_entries[:$h] | from_entries) | del(.counts)' ".translate/work/$1.json" > ".translate/work/$1-a.json"
    printf '%s\n' "$1-a"
  fi
  if [ "$count" -gt 1 ]; then
    jq --argjson h "$half" '.files |= (to_entries[$h:] | from_entries) | del(.counts)' ".translate/work/$1.json" > ".translate/work/$1-b.json"
    printf '%s\n' "$1-b"
  fi
}
if [ "$TOTAL" -gt 0 ]; then
  for PACKET in .translate/work/*.json; do
    [ -f "$PACKET" ] || continue
    PACKET=$(basename "$PACKET" .json)
    translate_packet "$PACKET"
    if [ ! -f ".translate/results/$PACKET.json" ]; then
      # Retry without results in halves; halves with at least two units may split once more, but quarters never split.
      for HALF in $(split_packet "$PACKET"); do
        log "packet $PACKET had no results; retrying as $HALF"
        translate_packet "$HALF"
        if [ ! -f ".translate/results/$HALF.json" ] && jq -e '[.files[]?.units | length] | add >= 2' ".translate/work/$HALF.json" >/dev/null; then
          for QUARTER in $(split_packet "$HALF"); do
            log "packet $HALF had no results; retrying as $QUARTER"
            translate_packet "$QUARTER"
          done
        fi
      done
    fi
  done
fi
git checkout -- .
git clean -fdq
[ "$PLAN_SUM" = "$(shasum -a 256 .translate/plan.json | cut -d' ' -f1)" ] || fail "plan.json changed during model calls"
node scripts/docs-translation/apply.js --plan .translate/plan.json --failed-state .translate/failed-state.json
APPLY_SUMMARY=$(node scripts/docs-translation/apply.js --plan .translate/plan.json --results .translate/results --report .translate/report.json --report-md .translate/report.md)
log "$APPLY_SUMMARY"
APPLIED=$(printf '%s' "$APPLY_SUMMARY" | jq -r .applied)
REJECTED=$(printf '%s' "$APPLY_SUMMARY" | jq -r .rejected)
NO_RESULT=$(printf '%s' "$APPLY_SUMMARY" | jq -r .missing)
DEFERRED_UNITS=$(printf '%s' "$SUMMARY" | jq -r .deferred_units)
REVIEW_TALLY=skipped
REVIEW_USED=skipped
if [ "$REVIEW_CALLS" -gt 0 ]; then
  REVIEW_TALLY="$REVIEW_OK of $REVIEW_CALLS calls ok"
  REVIEW_BY=
  [ "$CODEX_REVIEW_OK" -eq 0 ] || REVIEW_BY=$REVIEW_MODEL
  [ "$FALLBACK_REVIEW_OK" -eq 0 ] || REVIEW_BY="${REVIEW_BY:+$REVIEW_BY and }$FALLBACK_REVIEW_MODEL on the pool lane"
  REVIEW_NOTES=
  [ -z "$REVIEW_REJECTED" ] || REVIEW_NOTES="Codex rejected $REVIEW_MODEL: $REVIEW_REJECTED"
  if [ "$REVIEW_OK" -lt "$REVIEW_CALLS" ]; then
    REVIEW_NOTES="${REVIEW_NOTES:+$REVIEW_NOTES; }$((REVIEW_CALLS - REVIEW_OK)) of $REVIEW_CALLS calls failed, first on $REVIEW_ERROR_MODEL: $REVIEW_ERROR"
  fi
  REVIEW_USED="${REVIEW_BY:-none}${REVIEW_NOTES:+ ($REVIEW_NOTES)}"
fi
log "units: planned $TOTAL, done $APPLIED, rejected $REJECTED, no result $NO_RESULT, deferred $DEFERRED_UNITS; review: $REVIEW_TALLY"
if [ "$REVIEW_CALLS" -gt 0 ] && [ "$REVIEW_OK" -eq 0 ]; then log "WARNING: no review call succeeded; review: $REVIEW_USED"; fi
if [ -z "$(git status --porcelain -- i18n)" ]; then
  if [ "$TOTAL" -eq 0 ]; then log "nothing to translate"; exit 0; fi
  fail "no translations accepted"
fi
N_FILES=$(printf '%s' "$APPLY_SUMMARY" | jq -r .files)
git add i18n
LOCALES=$(git diff --cached --name-only -- i18n | jq -Rsr '[split("\n")[] | split("/") | select(length > 2 and .[1] != "en") | .[1]] | unique | join(", ")')
git commit -m "docs(i18n): translate $APPLIED units in $N_FILES files"
publish() {
  if [ "$BRANCH" = main ] || [ "$BRANCH" = "$BASE" ]; then fail "refusing to push to $BRANCH"; fi
  git push --quiet -u origin "$BRANCH" || fail "push to $BRANCH failed"
  if [ -n "$PR" ]; then
    gh pr comment "$PR_NUMBER" --body-file .translate/pr-body.md > /dev/null || fail "comment on PR $PR_NUMBER failed"
  else
    gh label create docs-translate --color 1d76db --description "Automated local docs translation run" 2>/dev/null || true
    PR_URL=$(gh pr create -R wcpos/docs --base "$BASE" --head "$BRANCH" --label docs-translate --title "docs(i18n): automated docs translations $(date -u +%Y-%m-%d)${LANE:+ (lane $LANE)}" --body-file .translate/pr-body.md) || fail "opening a PR for $BRANCH failed"
  fi
}
if ! BASE_REF="origin/$BASE" node scripts/validate-frontmatter.js --check --changed ||
    ! BASE_REF="origin/$BASE" node scripts/check-translation-completeness.js --changed ||
    ! BASE_REF="origin/$BASE" node scripts/check-translation-safety.js; then
  FAILED_COMMIT=$(git rev-parse --short HEAD)
  git reset --hard --quiet HEAD~1
  cp .translate/failed-state.json i18n/translation-state.json
  git add i18n/translation-state.json
  if git diff --cached --quiet; then fail "validation failed (commit $FAILED_COMMIT)"; fi
  git commit --quiet -m "docs(i18n): record failed translation attempts"
  printf 'Validation failed for %s; its translations were not pushed. This commit records the failed attempts in i18n/translation-state.json so the retry cap applies.\n' "$FAILED_COMMIT" > .translate/pr-body.md
  publish
  fail "validation failed (commit $FAILED_COMMIT); attempts recorded on $BRANCH"
fi
{
  printf 'Applied %s of %s planned units in %s files (%s); rejected: %s; no result: %s; translator: %s (%s); review: %s; deferred: %s units.\n\n' "$APPLIED" "$TOTAL" "$N_FILES" "$LOCALES" "$REJECTED" "$NO_RESULT" "$TRANSLATOR" "$MODEL" "$REVIEW_USED" "$DEFERRED_UNITS"
  [ -z "$APP_TEXTS_NOTE" ] || printf '%s\n\n' "$APP_TEXTS_NOTE"
  cat .translate/report.md
  printf '\nGenerated by scripts/translate-docs-local.sh at %s.\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
} > .translate/pr-body.md
publish
log "$PR_URL"
if [ "$REVIEW_OK" -lt "$REVIEW_CALLS" ]; then
  fail "review failed for $((REVIEW_CALLS - REVIEW_OK)) of $REVIEW_CALLS packets after publishing $PR_URL; review: $REVIEW_USED"
fi
exit 0
