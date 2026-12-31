#!/usr/bin/env bash
# Host-local isolated PostgreSQL. No password, open port, pull, install or production config.
set -euo pipefail
cd "$(dirname "$0")/../.."
unset PGHOST PGPORT PGSERVICE PGPASSFILE PGDATABASE PGUSER PGPASSWORD PGOPTIONS PGSSLMODE PGSSLCERT PGSSLKEY INTELLI_DATABASE_URL INTELLI_ACCESS_FILE INTELLI_REMOTE_FILE INTELLI_GRANTS_FILE INTELLI_ACTION_DATABASE_URL
export INTELLI_KB_MODEL="${INTELLI_KB_MODEL:-$PWD/dist/test-model}"
test -s "$INTELLI_KB_MODEL/model_quantized.onnx"
test -x node_modules/.bin/tsc
test "$(id -u)" = 0 # peer authentication on the private Unix socket
docker image inspect postgres:17 --format 'Cached PostgreSQL image {{.Id}}'
tmp="$(mktemp -d /tmp/intelli-pg-lab.XXXXXXXX)"
mkdir "$tmp/socket"
chmod 0777 "$tmp/socket" # parent is mode 0700, shared only with the container
container=''
cleanup(){
 if [[ -n "$container" ]]; then docker stop -t 4 "$container" >/dev/null; fi
 if [[ -e "$tmp/result" ]]; then unlink "$tmp/result"; fi
 rmdir "$tmp/socket" "$tmp"
 echo "CLEANUP disposable PostgreSQL stopped, scratch directory removed"
}
trap cleanup EXIT
container=$(docker run --pull=never -d --rm --network none --read-only --user postgres  --tmpfs /var/lib/postgresql/data:rw,mode=1777 --tmpfs /tmp:rw,mode=1777  --mount "type=bind,src=$tmp/socket,dst=/run/test" --entrypoint /bin/sh postgres:17  -ec 'initdb -D /tmp/fixture -U root --auth-local=peer --auth-host=reject --no-locale --encoding=UTF8 >/dev/null; exec postgres -D /tmp/fixture -k /run/test -c listen_addresses= -c unix_socket_permissions=0700')
for i in $(seq 1 70); do
  if [[ -S "$tmp/socket/.s.PGSQL.5432" ]]; then break; fi
  sleep .1
done
if ! [[ -S "$tmp/socket/.s.PGSQL.5432" ]]; then docker logs "$container"; exit 1; fi

node tests/reviewed/writes.ts "$tmp/socket" | tee "$tmp/result"
node tests/reviewed/check-writes.ts "$tmp/result"
