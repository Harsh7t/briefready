#!/bin/bash
# npm run check: build once, then run every check at the same time.
set -e
npx next build >/dev/null
npx next start -p 3230 >/dev/null 2>&1 & server=$!
trap 'kill $server' EXIT
until curl -sf localhost:3230 >/dev/null; do sleep 0.2; done
export BASE_URL=http://localhost:3230
pids=()
npx vitest run & pids+=($!)
npx tsc --noEmit & pids+=($!)
npx playwright test --project=desktop --workers=2 --output=test-results/desktop & pids+=($!)
npx playwright test --project=phone --workers=2 --output=test-results/phone & pids+=($!)
failed=0
for p in "${pids[@]}"; do wait "$p" || failed=1; done
exit $failed
