#!/bin/sh
# Run first as the db entrypoint, then once as postgres during cluster creation.
# Never inject passwords into the Compose environment, process arguments or logs.
set -eu
secret() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
if [ "${1:-}" = start ]; then
  for dir in /run/intelli-app /run/intelli-worker; do
    chown postgres:postgres "$dir"
    chmod 755 "$dir"
  done
  export POSTGRES_PASSWORD="$(secret)"
  exec /usr/local/bin/docker-entrypoint.sh postgres -c listen_addresses=127.0.0.1 \
    -c log_statement=none -c log_min_error_statement=panic
fi

# Separate, read-only mounts expose only the credentials needed in each container.
(
  umask 022
  for role in studio_app studio_reader intelli_personal_read intelli_personal_append intelli_personal_web intelli_personal_owner; do
    dir=/run/intelli-app
    if [ "$role" = intelli_personal_owner ]; then dir=/run/intelli-worker; fi
    password=$(secret)
    printf "%s\n" "$password" > "$dir/$role"
    printf "CREATE ROLE %s LOGIN PASSWORD '%s';\n" "$role" "$password" |
      psql -Xq -v ON_ERROR_STOP=1 -U postgres -d studio
  done
  psql -Xq -v ON_ERROR_STOP=1 -U postgres -d studio <<'SQL'
REVOKE ALL ON DATABASE studio FROM PUBLIC;
GRANT CONNECT ON DATABASE studio TO studio_app,studio_reader;
GRANT CREATE ON SCHEMA public TO studio_app;
CREATE DATABASE intelli_personal OWNER intelli_personal_owner;
REVOKE ALL ON DATABASE intelli_personal FROM PUBLIC;
GRANT CONNECT ON DATABASE intelli_personal TO studio_app,intelli_personal_read,intelli_personal_append,intelli_personal_web;
SQL
)
