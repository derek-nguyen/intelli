#!/bin/sh
# Run from the installed Compose project with a trusted local test receipt.
set -eu
tested=$(cat "${1:?Provide the successful test receipt}")
approved=${2:?Provide the explicitly approved image ID}
case "$approved" in sha256:*) ;; *) exit 1 ;; esac
test "$tested" = "$approved" || { echo "No passing checks for that image" >&2; exit 1; }
test "$(docker image inspect --format '{{.Id}}' "$approved")" = "$approved"
export INTELLI_IMAGE="$approved"
docker compose config --quiet
docker compose up -d --wait --wait-timeout 40 web
