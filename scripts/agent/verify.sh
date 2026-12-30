#!/bin/bash
# Full offline check. Builds to a temp folder so dist/ is never written.
# Usage: bash scripts/agent/verify.sh

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT" || exit 1

FAILED=()

step() {
  local name="$1"
  shift
  echo "--- $name"
  "$@"
  case "$?" in
    0) echo "$name: OK" ;;
    # site-check.js without a browser. CI never skips it.
    75) echo "$name: SKIPPED" ;;
    *)
      echo "$name: FAIL"
      FAILED+=("$name")
      ;;
  esac
}

# Quoted glob: matches what CI's shell passes to Prettier.
format_check() {
  pnpm exec prettier --check '**/*.{js,md,yml,html,css}'
}

build_to_temp() {
  local out status
  out="$(mktemp -d)"
  pnpm exec ncc build src/index.js -o "$out" --license licenses.txt > /dev/null
  status=$?
  rm -rf "$out"
  return "$status"
}

dist_untouched() {
  local branch base
  branch="$(git branch --show-current)"
  case "$branch" in
    release-please--*) return 0 ;;
  esac
  base="$(git merge-base origin/main HEAD)" || return 1
  git diff --quiet "$base" -- dist/ || return 1
  [ -z "$(git ls-files --others --exclude-standard -- dist/)" ]
}

step format format_check
step lint pnpm run lint
# CI=true: a missing snapshot fails instead of being written.
step tests env CI=true pnpm exec vitest run
step contract node scripts/agent/action-contract.js
step build build_to_temp
step site node scripts/ci/site-check.js
step dist dist_untouched

if [ "${#FAILED[@]}" -eq 0 ]; then
  echo "Verify: PASS"
else
  echo "Verify: FAIL (${FAILED[*]})"
  exit 1
fi
