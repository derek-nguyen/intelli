import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

const canonical = 'compose.yaml';

function checkLayout(files: string[], read: (path: string) => string) {
  assert(files.includes(canonical), 'Restore ' + canonical);
  for (const path of files) {
    if (path === canonical || !/\.(ya?ml|json)$/i.test(path)) continue;
    assert.doesNotMatch(
      path.split('/').at(-1)!,
      /(?:^|[/_.-])compose[.-]/i,
      'Use ' + canonical + ' instead of ' + path,
    );
    // Catch a second project even if it is called stack.yaml or docker.json.
    const source = read(path);
    if (/(?:^|[,{])\s*["']?services["']?\s*:/m.test(source)) {
      assert(!parse(source)?.services, 'Move services from ' + path + ' into ' + canonical);
    }
  }
  const project = parse(read(canonical), { merge: true });
  assert.equal(project.name, 'intelli');
  assert(!project.include, 'Keep the complete deployment in ' + canonical);
  assert(!JSON.stringify(project).includes('INTELLI_DB_CONTAINER'));
  assert.deepEqual(Object.keys(project.services).sort(), ['app', 'db', 'worker']);
  const { app, worker, db } = project.services;
  assert.deepEqual(app.secrets, ['oidc']);
  assert(!worker.secrets && !db.secrets);
  assert.deepEqual(JSON.parse(read('deploy/oidc.disabled.json')), {});
  for (const service of [app, worker]) {
    assert.equal(service.network_mode, 'service:db');
    assert.equal(service.depends_on.db.condition, 'service_healthy');
    assert(!service.ports && !service.extends && !service.profiles);
  }
  assert.equal(worker.image, app.image);
  assert.equal(worker.build.dockerfile, 'deploy/api.Dockerfile');
  assert.equal(app.pull_policy, 'never');
  assert(!app.build);
  assert.equal(app.depends_on.worker.condition, 'service_healthy');
  assert.deepEqual(app.command, ['node', 'server/host.ts']);
  assert.deepEqual(worker.command, ['node', 'scripts/personal-knowledge.ts', 'host']);
  assert.deepEqual(worker.volumes.sort(), ['model:/app/model', 'worker-auth:/run/credentials:ro']);
  assert.deepEqual(app.volumes.sort(), ['app-auth:/run/credentials:ro', 'model:/app/model:ro']);
  assert(!JSON.stringify(project).includes(':?'));
  assert.deepEqual(Object.keys(project.volumes).sort(), ['app-auth', 'data', 'model', 'worker-auth']);
  for (const volume of Object.values(project.volumes)) assert(!volume || !Object.hasOwn(volume, 'external'));
  assert.deepEqual(db.ports, ['127.0.0.1:${INTELLI_PORT:-3000}:3000']);
  for (const service of [app, worker, db]) assert(!service.env_file && service.healthcheck);
}

test('Intelli ships one self-hosted Compose project', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((path) => path && existsSync(path));
  checkLayout(files, (path) => readFileSync(path, 'utf8'));
});

test('reject project splits, overlays and external container IDs', () => {
  for (const extra of [
    'deploy/personal/compose.yaml',
    'docker-compose.yml',
    'compose.override.yaml',
    'other/stack.yaml',
    'second.json',
  ]) {
    assert.throws(
      () => checkLayout([canonical, extra], () => '{ "services": { "another": {} } }'),
      /compose\.yaml/,
    );
  }
  const file = readFileSync(canonical, 'utf8');
  assert.throws(
    () =>
      checkLayout([canonical], (path) =>
        path !== canonical ? '{}' : file.replaceAll('service:db', 'container:external'),
      ),
    /service:db/,
  );
});
