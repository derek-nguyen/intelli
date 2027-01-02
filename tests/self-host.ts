import { createHash, randomBytes } from 'node:crypto';
import { unzipSync } from 'fflate';
import { encryptedCopy } from './postgres.ts';
// Run with a fresh, uniquely named project. No .env, gateway, database client or host secrets.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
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
function transfer(noteId: string, read: string, write: string) {
  const dir = mkdtempSync(join(tmpdir(), 'note-file-'));
  const source = join(dir, 'example.bin');
  const destination = join(dir, 'copy.bin');
  const run = (token: string, ...args: string[]) =>
    spawnSync(process.execPath, ['scripts/note-file.ts', ...args], {
      env: { PATH: process.env.PATH, INTELLI_MCP_TOKEN: token, INTELLI_MCP_URL: origin + '/mcp' },
      encoding: 'utf8',
    });
  try {
    const bytes = randomBytes(1024 * 1024 + 1);
    writeFileSync(source, bytes);
    const sent = run(write, 'upload', noteId, source);
    assert.equal(sent.status, 0, sent.stderr);
    const { attachmentId, sha256, version } = JSON.parse(sent.stdout);
    assert.equal(sha256, createHash('sha256').update(bytes).digest('hex'));
    const requestId = sent.stderr.match(/retry arguments: ([a-f0-9-]+)/)?.[1];
    assert(requestId);
    const retry = run(write, 'upload', noteId, source, requestId, String(version - 1));
    assert.equal(retry.status, 0, retry.stderr);
    assert.equal(retry.stdout, sent.stdout);
    const received = run(read, 'download', noteId, attachmentId, destination);
    assert.equal(received.status, 0, received.stderr);
    assert.deepEqual(readFileSync(destination), bytes);
    const denied = run(read, 'upload', noteId, source);
    assert.equal(denied.status, 1);
    assert.match(denied.stderr, /forbidden/);
    assert(!denied.stderr.includes(read));
    assert(sent.stdout.length < 400);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
    const filePath = '/attachments/' + id;
    const bytes = randomBytes(40000);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const part = (offset: number) => ({
      noteId: id,
      requestId: 'upload-one',
      expectedVersion: 0,
      name: 'field.bin',
      size: bytes.length,
      sha256: hash,
      offset,
      data: bytes.subarray(offset, offset + 16384).toString('base64'),
    });
    const attachments = (tools: string[]) => tools.filter((t) => t.includes('attachment')).sort();
    const reading = ['list_note_attachments', 'read_note_attachment'];
    assert.deepEqual(attachments(await readonly.tools()), reading);
    assert.deepEqual(attachments(await next.tools()), [
      ...reading,
      'remove_note_attachment',
      'upload_note_attachment',
    ]);
    await readonly.call('upload_note_attachment', part(0), 'forbidden');
    assert.equal((await next.call('upload_note_attachment', part(0))).nextOffset, 16384);
    assert.deepEqual((await readonly.call('list_note_attachments', { noteId: id })).files, []);
    await next.call('upload_note_attachment', part(16384));
    const { attachmentId } = await next.call('upload_note_attachment', part(32768));
    const readFile = async (client: typeof next, file: unknown) => {
      const pieces: Buffer[] = [];
      let offset: number | null = 0;
      while (offset !== null) {
        const reply: Record<string, unknown> = await client.call('read_note_attachment', {
          noteId: id,
          attachmentId: file,
          offset,
        });
        pieces.push(Buffer.from(String(reply.data), 'base64'));
        offset = reply.nextOffset as number | null;
      }
      return Buffer.concat(pieces);
    };
    const other = await connect(read);
    assert.deepEqual(await readFile(other, attachmentId), bytes);
    await other.close();
    await check(filePath, 401);
    await check(filePath + '/download/' + attachmentId, 403, {
      headers: { authorization: 'Bearer ' + write },
    });
    assert.equal(
      (
        await page.request.post(origin + filePath + '/remove', {
          headers: { origin: 'https://other.invalid' },
        })
      ).status(),
      403,
    );
    const current = await page.request.get(origin + filePath + '/download/' + attachmentId);
    assert.match(current.headers()['cache-control'], /no-store/);
    assert.deepEqual(await current.body(), bytes);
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
    const panel = page.getByRole('region', { name: 'Attachments' });
    await page.getByRole('button', { name: 'Attachments', exact: true }).press('Enter');
    await panel.getByText('field.bin').waitFor();
    assert(await panel.evaluate((element) => document.activeElement === element));
    const png = await page.locator('.note-preview').screenshot();
    const select = async (name: string, buffer: Buffer) => {
      const chooser = page.waitForEvent('filechooser');
      await panel.getByRole('button', { name: 'Add file' }).press('Enter');
      await (await chooser).setFiles({ name, buffer, mimeType: 'application/octet-stream' });
    };
    await select('empty', Buffer.alloc(0));
    await panel.getByRole('alert').waitFor();
    // Lose the browser response after publication. Retry must use the same operation ID.
    await page.route(
      '**' + filePath + '/upload',
      async (route) => {
        assert.equal((await route.fetch()).status(), 200);
        await route.abort();
      },
      { times: 1 },
    );
    await select('capture.png', png);
    await panel.getByRole('button', { name: 'Retry' }).press('Enter');
    await panel.getByRole('button', { name: 'Preview capture.png' }).press('Enter');
    const image = panel.getByRole('img', { name: 'capture.png' });
    await image.evaluate((i: HTMLImageElement) => i.decode());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const pdf = await page.pdf();
    await select('study.pdf', pdf);
    await panel.getByRole('button', { name: 'Preview study.pdf' }).click();
    await panel.locator('iframe').waitFor();
    const listing = (await (await page.request.get(origin + filePath)).json()).files;
    const pngId = listing.find((f: { name: string }) => f.name === 'capture.png').id;
    const pdfId = listing.find((f: { name: string }) => f.name === 'study.pdf').id;
    assert.deepEqual(await (await page.request.get(origin + filePath + '/preview/' + pdfId)).body(), pdf);
    const archive = unzipSync(await (await page.request.get(origin + filePath + '/bundle')).body());
    assert.deepEqual(Buffer.from(archive['files/' + pngId + '.png']), png);
    assert.deepEqual(Buffer.from(archive['files/' + pdfId + '.pdf']), pdf);
    assert.deepEqual(Buffer.from(archive['files/' + attachmentId + '.bin']), bytes);
    assert.match(Buffer.from(archive['note.md']).toString(), /bright teal kite/);
    await select('unsafe.svg', Buffer.from('<svg onload="alert(1)"/>'));
    await panel.getByText('unsafe.svg').waitFor();
    const unsafe = (await (await page.request.get(origin + filePath)).json()).files.at(-1);
    assert.equal((await page.request.get(origin + filePath + '/preview/' + unsafe.id)).status(), 404);
    page.once('dialog', (d) => void d.accept());
    await panel.getByRole('button', { name: 'Remove unsafe.svg' }).click();
    await panel.getByText('unsafe.svg').waitFor({ state: 'detached' });
    assert.equal((await page.request.get(origin + filePath + '/download/' + unsafe.id)).status(), 404);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.keyboard.press('Escape');
    const search = page.getByRole('searchbox', { name: 'Search in All notes' });
    await search.fill('teal');
    await page.locator('a.library-row').filter({ hasText: 'teal' }).first().click();
    await panel.getByRole('button', { name: 'Preview capture.png' }).press('Enter');
    await image.evaluate((i: HTMLImageElement) => i.decode());
    await page.keyboard.press('Escape');
    assert.equal(await search.inputValue(), 'teal');
    await search.fill('Welcome');
    await page.locator('a.library-row').filter({ hasText: 'Welcome to Intelli' }).first().click();
    await panel.getByText(/Up to 25 MiB/).waitFor();
    assert.equal(await panel.getByText('capture.png').count(), 0);
    await page.goto(origin + '/settings');
    await page.getByLabel('Agent name').waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const path of ['/workspace', '/goals']) {
      await page.goto(origin + path);
      await page.locator(path === '/workspace' ? '#projects' : '#requests').waitFor();
      assert.equal(await page.getByRole('button', { name: /^(Reload|Sign out)$/ }).count(), 0);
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
    assert.equal((await page.request.get(origin + filePath + '/preview/' + pngId)).status(), 401);
    // Replace only this disposable project's synthetic personal database with an
    // encrypted dump restored into an empty database before restarting the app.
    compose('stop', 'app', 'worker');
    const dump = execFileSync('docker', ['exec', db, 'pg_dump', '-Fc', '-U', 'postgres', 'intelli_personal']);
    const sql = (statement: string) =>
      compose(
        'exec',
        '-T',
        'db',
        'psql',
        '-X',
        '-U',
        'postgres',
        '-d',
        'studio',
        '-v',
        'ON_ERROR_STOP=1',
        '-c',
        statement,
      );
    sql('ALTER DATABASE intelli_personal RENAME TO prior_test_copy');
    sql('CREATE DATABASE intelli_personal OWNER intelli_personal_owner');
    execFileSync(
      'docker',
      ['exec', '-i', db, 'pg_restore', '-e', '-U', 'postgres', '-d', 'intelli_personal'],
      { input: encryptedCopy(dump) },
    );
    compose('down', '--timeout', '5');
    compose(...start, '--no-build');
    await login(page);
    const after = await connect(read);
    const restored = await after.call('get_note', { id, view: 'markdown' });
    assert.equal(restored.version, 2);
    assert.match(String(restored.markdown), /bright teal kite/);
    await page.goto(url);
    await panel.getByText('study.pdf').waitFor();
    for (const [file, expected] of [
      [attachmentId, bytes],
      [pngId, png],
      [pdfId, pdf],
    ] as const) {
      assert.deepEqual(await readFile(after, file), expected);
      assert.deepEqual(
        await (await page.request.get(origin + filePath + '/download/' + file)).body(),
        expected,
      );
    }
    assert.equal((await after.call('list_note_attachments', { noteId: id })).version, 5);
    const editor = await connect(write);
    await editor.call('remove_note_attachment', {
      noteId: id,
      attachmentId,
      expectedVersion: 5,
      requestId: 'remove-one',
    });
    await after.call('read_note_attachment', { noteId: id, attachmentId, offset: 0 }, 'not_found');
    await editor.call('upload_note_attachment', { ...part(0), expectedVersion: 6, requestId: 'incomplete' });
    transfer(id, read, write);
    await editor.close();
    await page.goto(origin + '/settings');
    await after.close();
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByRole('button', { name: 'Revoke Writer' }).click();
    await page.getByRole('button', { name: 'Revoke Writer' }).waitFor({ state: 'detached' });
    await check('/mcp', 401, { method: 'POST', headers: { authorization: 'Bearer ' + write } });
    assert.deepEqual(failures, []);
    console.log(
      'PASS first install, scopes, cross-session edits, browser, attachment transfer, offline ZIP, encrypted restore, restart and revocation',
    );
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
