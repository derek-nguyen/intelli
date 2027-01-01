#!/usr/bin/env bash
# Rehearse on a unique engine project with tmpfs PostgreSQL and synthetic data.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${INTELLI_API_IMAGE:?Local candidate image ID}" "${INTELLI_IMAGE:?Approved sample image ID}"
: "${HORIZON_TEST_DIR:?Gateway horizon directory}" "${HORIZON_PYTHON:?Gateway interpreter}"
for image in "$INTELLI_API_IMAGE" "$INTELLI_IMAGE"; do
  [[ $image =~ ^sha256:[0-9a-f]{64}$ && $(docker image inspect "$image" -f '{{.Id}}') == "$image" ]]
done
unset COMPOSE_PROJECT_NAME COMPOSE_FILE COMPOSE_ENV_FILES
export COMPOSE_DISABLE_ENV_FILE=1 INTELLI_PORT=0 INTELLI_MCP_PORT=0 INTELLI_VOLUME=unused
dir=$(mktemp -d /tmp/intelli-studio.XXXXXXXX)
project="lab-${dir##*.}"
project="${project,,}"
compose() { docker compose -f "$dir/compose.json" -p "$project" "$@"; }
[[ -z $(docker ps -aq --filter "label=com.docker.compose.project=$project") ]]
mkdir -p "$dir/backend"/{app,remote,db,model}
cp "${INTELLI_LEGACY_COMPOSE:?Path to the archived managed studio template}" "$dir/compose.yaml"
docker compose -p "$project" -f "$dir/compose.yaml" config --format json |
  jq 'del(.volumes) |
      .services.db.volumes |= map(select(.type == "bind")) |
      .services.db.tmpfs=["/var/lib/postgresql/data"] |
      .services[].restart="no" | .services.db.ports |= map(del(.published))' > "$dir/compose.json"
transition=""
cleanup() {
  if [[ -n $transition ]]; then docker stop -t 4 "$transition" >/dev/null || true; fi
  compose down --timeout 5
  [[ $dir == /tmp/intelli-studio.???????? ]] && rm -rf -- "$dir"
}
trap cleanup EXIT
umask 077
openssl rand -hex 24 > "$dir/backend/db/admin"
reader=$(openssl rand -hex 24)
writer=$(openssl rand -hex 24)
token=$(printf 'a%.0s' {1..64})
cat > "$dir/backend/app/env" <<ENV
INTELLI_DATABASE_URL=postgres://postgres:$(cat "$dir/backend/db/admin")@127.0.0.1/studio
INTELLI_ACCESS_FILE=/run/app/access.json
ENV
echo '{"owner":"studio","clients":[{"id":"reviewer","reviewer":true,"token":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}]}' > "$dir/backend/app/access.json"
cat > "$dir/backend/remote/env" <<ENV
INTELLI_DATABASE_URL=postgres://labreader:$reader@127.0.0.1/studio
INTELLI_ACTION_DATABASE_URL=postgres://labwriter:$writer@127.0.0.1/studio
INTELLI_REMOTE_FILE=/run/remote/access.json
INTELLI_GRANTS_FILE=/run/remote/grants.json
INTELLI_REMOTE_BIND=bridge
ENV
echo '{"enabled":true,"audience":"intelli-mcp","owner":"studio","clients":[{"id":"composio-lab","token":"'"$token"'","expiresAt":"2099-01-01T00:00:00Z"}]}' > "$dir/backend/remote/access.json"
echo '{"clientId":"composio-lab","report":{"id":"annual","goalId":"income","metricId":"ownership-income","unit":"USD","period":"2025","expiresAt":"2099-01-01T00:00:00Z"}}' > "$dir/backend/remote/grants.json"
chmod 700 "$dir/backend"/{remote,app}
chown -R 1001:1001 "$dir/backend/app"
chown -R 1000:1000 "$dir/backend/remote"
compose up -d --wait db
db=$(compose ps -q db)
api=$(compose port db 4311)
web=$(compose port db 8080)
echo "Lab bindings $api $web"
[[ $api == 127.0.0.1:* && $web == 127.0.0.1:* ]]
for task in migrate seed; do
  docker run --rm --pull never --network "container:$db" --user 1001:1001 -v "$dir/backend/app:/run/app:ro" "$INTELLI_API_IMAGE" node --env-file=/run/app/env server/db.ts "$task"
done
sql() { docker exec -i "$db" psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d studio; }
sql <<SQL
CREATE ROLE labreader LOGIN PASSWORD '$reader';
CREATE ROLE labwriter LOGIN PASSWORD '$writer';
GRANT SELECT ON intelli_records,intelli_events TO labreader,labwriter;
GRANT INSERT ON intelli_records,intelli_events TO labwriter;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO labwriter;
INSERT INTO kb_requests(owner,collection,client,request,grants,payload,base)
 VALUES ('studio','lab','composio-lab','held','{}','{}','fixture');
INSERT INTO kb_journal(job,event) SELECT id,'{"status":"held"}' FROM kb_requests;
SQL
gateway() {
  (cd "$HORIZON_TEST_DIR" && INTELLI_LAB_PORT="${api##*:}" "$HORIZON_PYTHON" -m unittest test_studio)
  [[ $(sql <<< "select count(*) from intelli_events") == 1 ]]
  [[ $(sql <<< "select event->>'status' from kb_journal") == held ]]
}
start_transition() {
  transition=$(docker run --rm -d --pull never --network "container:$db" --user 1000:1000 -v "$dir/backend/remote:/run/remote:ro" "$INTELLI_API_IMAGE" node --env-file=/run/remote/env server/remote.ts --transition)
  for i in {1..30}; do
    if [[ $(curl -s -o /dev/null -w '%{http_code}' -X POST "http://$api/mcp" || true) == 401 ]]; then break; fi
    sleep .5
  done
  curl -fsS -H "Authorization: Bearer $token" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' "http://$api/mcp" | jq -e '.result.tools | length == 7'
  gateway
}
start_transition
docker stop "$transition" >/dev/null
transition=""
compose up -d --no-deps --wait --wait-timeout 90 --no-build --pull never app || { compose logs app; exit 1; }
[[ $(compose ps -q db) == "$db" ]]
app=$(compose ps -q app)
for uid in 1000 1001; do
  blocked=app; [[ $uid == 1001 ]] && blocked=remote
  docker exec -u "$uid" "$app" sh -ec "test ! -r /run/$blocked/env && test ! -r /run/$blocked/access.json"
done
docker exec -u 1000 "$app" node -e '
const fs=require("node:fs"),assert=require("node:assert/strict"),seen=[];
for(const pid of fs.readdirSync("/proc").filter(id=>/^\d+$/.test(id)&&+id!==process.pid)){
 const status=fs.readFileSync("/proc/"+pid+"/status","utf8");
 const uid=Number(status.match(/^Uid:\s+(\d+)/m)[1]);
 assert.match(status,/^CapEff:\s+0+$/m);
 if(uid===1001)assert.throws(()=>fs.readFileSync("/proc/"+pid+"/environ"),{code:"EACCES"});
 seen.push(uid);
}
assert.deepEqual(seen.sort(),[1000,1001,1002]);'
for file in index.html today.html review.html filing-desk.html version.txt; do
  curl -fsS "http://$web/$file" | sha256sum >> "$dir/before"
done
node tests/horizon-browser.ts save "http://$web" "$dir/profile.json"
[[ $(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $token" -X POST "http://$api/mcp") == 403 ]]
[[ $(curl -s -o /dev/null -w '%{http_code}' "http://$api/api/v1/capabilities") == 401 ]]
[[ $(curl -s -o /dev/null -w '%{http_code}' "http://$web/api/v1/capabilities") == 404 ]]
gateway
version=$(curl -fsS "http://$web/version.txt")
[[ $version == "$SAMPLE_VERSION" ]]
node "${HOSTED_TEST:-tests/hosted.ts}" "http://$web" "$version" --studio
# A listener death must stop the candidate. Recover using the transitional listener.
docker exec -u 1000 "$app" node -e 'const fs=require("node:fs"); for(const p of fs.readdirSync("/proc").filter(p=>/^\d+$/.test(p))) if(fs.readFileSync("/proc/"+p+"/cmdline","utf8").split("\0").includes("server/remote.ts"))process.kill(+p,"SIGKILL")'
[[ $(timeout 15 docker wait "$app") == 1 ]]
start_transition
[[ $(compose ps -q db) == "$db" ]]
docker stop "$transition" >/dev/null
transition=""
compose up -d --no-deps --wait --wait-timeout 90 --no-build --pull never app
for file in index.html today.html review.html filing-desk.html version.txt; do
  curl -fsS "http://$web/$file" | sha256sum >> "$dir/after"
done
cmp "$dir/before" "$dir/after"
node tests/horizon-browser.ts restore "http://$web" "$dir/profile.json"
gateway
[[ $(compose ps -q db) == "$db" ]]
echo 'PASS isolated transition, app-only deployment, failure and rollback with original database, held request and single report'
