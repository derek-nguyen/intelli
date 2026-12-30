#!/usr/bin/env bash
# Synthetic commands must overlap, and every failed child must fail the step.
set -eu
stub=$(mktemp -d)
trap 'rm -rf -- "$stub"' EXIT
export STUB="$stub"
cat > "$stub/check" <<'CHECK'
#!/usr/bin/env bash
set -eu
key="${1##*/}"
if [[ "$key" == run ]]; then key=$2; elif [[ "$key" == build ]]; then key=image; fi
if [[ "$key" == test:api ]]; then
  test -f "$STUB/build.done"
  touch "$STUB/api.done"
  [[ "$FAIL" != test:api ]]
  exit
fi
touch "$STUB/$key.started"
for i in {1..100}; do
  files=("$STUB"/*.started)
  if (( ${#files[@]} == N )); then
    touch "$STUB/$key.done"
    [[ "$key" != "$FAIL" ]]
    exit
  fi
  sleep 0.02
done
exit 2
CHECK
chmod +x "$stub/check"
for command in npm docker node python3; do ln -s check "$stub/$command"; done
for group in services journeys; do
  if [[ "$group" == services ]]; then
    tasks=(image build vault-compatibility.ts knowledge:model)
  else
    tasks=(test:knowledge check_release.py)
  fi
  failures=(none "${tasks[@]}")
  if [[ "$group" == services ]]; then failures+=(test:api); fi
  for fail in "${failures[@]}"; do
    status=0
    PATH="$stub:$PATH" N=${#tasks[@]} FAIL="$fail" bash scripts/parallel-checks.sh "$group" || status=$?
    for task in "${tasks[@]}"; do test -f "$stub/$task.done"; done
    if [[ "$group" == services && "$fail" != build ]]; then test -f "$stub/api.done"; fi
    if [[ "$fail" == none ]]; then test "$status" = 0; else test "$status" = 1; fi
    rm -- "$stub"/*.started "$stub"/*.done
  done
done
