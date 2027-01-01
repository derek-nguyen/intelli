// Run with a fresh, uniquely named project. No .env, gateway, database client or host secrets.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium, type Page } from 'playwright-core';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const project = 'intelli-test-' + randomUUID();
const socket = createServer().listen(0, '127.0.0.1');
await once(socket, 'listening');
const address = socket.address();
assert(address && typeof address === 'object');
const port = String(address.port);
socket.close();
const origin = 'http://127.0.0.1:' + port;
const model = process.argv.includes('--model');
const candidate = process.env.INTELLI_TEST_IMAGE_ID;
if (candidate) assert.match(candidate, /^sha256:[a-f0-9]{64}$/);
const env = {
  ...process.env,
  COMPOSE_DISABLE_ENV_FILE: '1',
  INTELLI_PORT: port,
  INTELLI_ORIGIN: '',
  INTELLI_MODEL_DOWNLOAD: model ? 'auto' : 'off',
  INTELLI_RUNTIME_IMAGE: project + ':test',
  INTELLI_PULL_POLICY: candidate ? 'never' : 'build',
};
function compose(...args: string[]) {
  return execFileSync('docker', ['compose', '-f', 'compose.yaml', '-p', project, ...args], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
    encoding: 'utf8',
  }).trim();
}
async function connect(token: string) {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(origin + '/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + token } },
    }),
  );
  return {
    tools: async () => (await client.listTools()).tools.map((t) => t.name),
    call: async (name: string, args: Record<string, unknown>, error?: string) => {
      const result = await client.callTool({ name, arguments: args });
      assert.equal(
        result.isError ?? false,
        !!error,
        name + ' returned ' + (result.structuredContent as Record<string, unknown>)?.code,
      );
      const data = result.structuredContent as Record<string, unknown>;
      assert.equal(data.code, error);
      return data;
    },
    close: () => client.close(),
  };
}
const password = randomUUID();
async function login(page: Page, setup = false) {
  await page.goto(origin);
  await page.getByLabel('Username').fill('owner');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: setup ? 'Create account' : 'Sign in' }).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Agent name').waitFor();
}
async function token(page: Page, name: string, write = false) {
  await page.getByLabel('Agent name').fill(name);
  if (write) await page.getByLabel(/Also allow/).check();
  await page.getByRole('button', { name: 'Create token' }).click();
  const value = await page.locator('.secret code').innerText();
  assert.match(value, /^intelli_[a-f0-9]{64}$/);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByText('Done', { exact: true }).click();
  return value;
}
const start = ['up', '-d', '--wait', '--wait-timeout', '120'];
async function exercise() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
    page.setDefaultTimeout(8000);
    const failures: string[] = [];
    page.on('pageerror', (e) => failures.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400) failures.push(r.status() + ' ' + new URL(r.url()).pathname);
    });
    const check = async (path: string, expected: number, options: RequestInit = {}) =>
      assert.equal((await fetch(origin + path, options)).status, expected, path);
    await check('/knowledge/list', 401);
    await check('/mcp', 401, { method: 'POST' });
    await check('/auth/setup', 403, { method: 'POST', headers: { origin: 'https://other.invalid' } });
    await login(page, true);
    assert.equal((await page.request.post(origin + '/mcp')).status(), 401);
    const post = (data: object) => ({
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    await check('/auth/login', 401, post({ username: 'owner', password: 'incorrect-account-password' }));
    await check('/auth/setup', 409, post({ username: 'other', password }));
    const read = await token(page, 'Reader');
    const write = await token(page, 'Writer', true);
    await check('/mcp', 403, { method: 'POST', headers: { origin, authorization: 'Bearer ' + write } });
    await check('/auth/tokens', 403, { headers: { authorization: 'Bearer ' + write } });
    assert(!(await (await page.request.get(origin + '/auth/tokens')).text()).includes(write));
    const readonly = await connect(read);
    const capture = {
      hold: false,
      reason: 'Record thought',
      expectedVersion: 0,
      requestId: 'first',
      edits: [
        {
          op: 'capture',
          expectedVersion: 0,
          captureId: 'cross-session',
          title: 'Forecast',
          text: 'A bright ultramarine kite.',
        },
      ],
    };
    assert(!(await readonly.tools()).includes('save_notes'));
    await readonly.call('save_notes', capture, 'forbidden');
    const writer = await connect(write);
    assert((await writer.tools()).includes('save_notes'));
    const receipt = await writer.call('save_notes', capture);
    await writer.close();
    const next = await connect(write);
    async function verified(id: unknown) {
      for (let i = 0; i < 40; i++) {
        const change = await next.call('get_note_change', { id });
        if (change.status === 'verified') return change;
        assert.equal(change.status, 'queued');
        await wait(300);
      }
      throw Error('Worker did not verify receipt');
    }
    const change = await verified(receipt.id);
    const [{ id, url }] = change.notes as { id: string; url: string }[];
    assert.equal(change.url, origin + '/knowledge/#' + id);
    const note = await readonly.call('get_note', { id, view: 'markdown' });
    assert.equal(note.url, url);
    assert.match(String(note.markdown), /ultramarine/);
    const edit = {
      hold: false,
      requestId: 'change',
      expectedVersion: 1,
      reason: 'Correction',
      edits: [
        {
          op: 'revise',
          expectedVersion: 1,
          id,
          revision: note.revision,
          before: 'ultramarine',
          after: 'teal',
        },
      ],
    };
    await verified((await next.call('save_notes', edit)).id);
    await next.call('save_notes', { ...edit, requestId: 'outdated' }, 'version_conflict');
    for (let i = 0; ; i++) {
      const hits = await next.call('search_notes', { query: 'teal', scope: 'all' });
      assert.equal((hits.items as { id: string }[])[0].id, id);
      if (!model || hits.status === 'complete' || i === 40) {
        assert.equal(hits.status, model ? 'complete' : 'degraded');
        break;
      }
      await wait(500);
    }
    await readonly.close();
    await next.close();
    // Simulate opening a link supplied by an external agent.
    await page.goto('data:text/html,' + encodeURIComponent('<a href="' + url + '">Open note</a>'));
    await page.getByRole('link', { name: 'Open note' }).click();
    await page
      .getByText(/bright teal kite/)
      .last()
      .waitFor();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(origin + '/settings');
    await page.getByLabel('Agent name').waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const path of ['/workspace', '/goals']) {
      await page.goto(origin + path);
      await page.getByRole('button', { name: 'Reload', disabled: false }).waitFor();
      assert(!(await page.getByText('Reviewer token').count()));
    }
    assert.deepEqual(failures, []);
    const db = compose('ps', '-q', 'db'),
      worker = compose('ps', '-q', 'worker');
    env.INTELLI_PULL_POLICY = 'never';
    compose(...start, '--no-deps', '--force-recreate', '--no-build', 'app');
    assert.equal(compose('ps', '-q', 'db'), db);
    assert.equal(compose('ps', '-q', 'worker'), worker);
    await page.goto(origin + '/settings');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('button', { name: 'Sign in' }).waitFor();
    assert.equal((await page.request.get(origin + '/knowledge/list')).status(), 401);
    compose('down', '--timeout', '5');
    compose(...start, '--no-build');
    await login(page);
    const after = await connect(read);
    const restored = await after.call('get_note', { id, view: 'markdown' });
    assert.equal(restored.version, 2);
    assert.match(String(restored.markdown), /bright teal kite/);
    await after.close();
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByRole('button', { name: 'Revoke Writer' }).click();
    await page.getByRole('button', { name: 'Revoke Writer' }).waitFor({ state: 'detached' });
    await check('/mcp', 401, { method: 'POST', headers: { authorization: 'Bearer ' + write } });
    assert.deepEqual(failures, []);
    console.log('PASS first install, scopes, cross-session edits, browser, restart and revocation');
  } finally {
    await browser.close();
  }
}
if (candidate) execFileSync('docker', ['tag', candidate, env.INTELLI_RUNTIME_IMAGE]);
try {
  compose(...start);
  if (candidate) {
    for (const service of ['app', 'worker']) {
      const container = compose('ps', '-q', service);
      assert.equal(
        execFileSync('docker', ['inspect', '-f', '{{.Image}}', container], { encoding: 'utf8' }).trim(),
        candidate,
      );
    }
  }
  await exercise();
} finally {
  compose('down', '--timeout', '5', '--volumes');
  execFileSync('docker', ['image', 'rm', env.INTELLI_RUNTIME_IMAGE]);
}
