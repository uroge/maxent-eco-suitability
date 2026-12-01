#!/bin/sh
# Runs every scientific test and stops at the first failure.
set -eu

cd "$(dirname "$0")/.."

count=0
for test in tests/test-*.R; do
  echo "== ${test}"
  Rscript "${test}"
  count=$((count + 1))
done

if [ "${count}" -eq 0 ]; then
  echo 'No R tests were found.' >&2
  exit 1
fi
echo "${count} R test files passed."
