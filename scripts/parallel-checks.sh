#!/usr/bin/env bash
# Keep the required sample job and its two acceptance steps. Collect every
# result before returning so a later success cannot hide a failed sibling.
set -eu
pids=()
names=()
start_check() {
  names+=("$*")
  "$@" &
  pids+=("$!")
}
build_and_api() {
  # The API browser fixture needs the generated goals bundle.
  npm run build && npm run test:api
}
case "${1:-}" in
  services)
    start_check build_and_api
    start_check docker build -f deploy/api.Dockerfile .
    start_check node tests/vault-compatibility.ts
    start_check npm run knowledge:model
    ;;
  journeys)
    # The two browser suites write disjoint named visual checkpoints.
    start_check npm run test:knowledge
    start_check python3 scripts/check_release.py
    ;;
  *) exit 2 ;;
esac
failed=0
for i in "${!pids[@]}"; do
  if ! wait "${pids[$i]}"; then
    echo "Failed ${names[$i]}"
    failed=1
  fi
done
exit "$failed"
