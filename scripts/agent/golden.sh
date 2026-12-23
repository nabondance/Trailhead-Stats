#!/bin/bash
# Compare rendered output with the v2 baseline.
# Usage: bash scripts/agent/golden.sh [--update]

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT" || exit 1

if [ "$1" = "--update" ]; then
  exec pnpm exec vitest run __tests__/golden.test.js --coverage.enabled=false -u
fi
# CI=true: a missing snapshot fails instead of being written.
CI=true exec pnpm exec vitest run __tests__/golden.test.js --coverage.enabled=false
