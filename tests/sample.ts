import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sample } from '../server/sample.ts';

const root = mkdtempSync(join(tmpdir(), 'intelli-site-'));
try {
  const names = ['index.html', 'today.html', 'filing-desk.html', 'review.html', 'version.txt'];
  const editorFiles = ['knowledge.html', 'knowledge.js', 'knowledge.css'];
  for (const name of [...names, ...editorFiles, 'access.json']) writeFileSync(join(root, name), 'fixture ' + name);
  const server = sample(root).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    for (const name of ['', ...names]) {
      const url = base + '/' + name + '?from=browser';
      const response = await fetch(url);
      assert.equal(response.status, 200);
      assert.equal(await response.text(), 'fixture ' + (name || 'index.html'));
      assert.ok(response.headers.get('content-type')?.startsWith(name === 'version.txt' ? 'text/plain' : 'text/html'));
      const head = await fetch(url, { method: 'HEAD' });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-length'), response.headers.get('content-length'));
      assert.equal(await head.text(), '');
    }
    const post = await fetch(base + '/', { method: 'POST' });
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('allow'), 'GET, HEAD');
    for (const path of [
      '/knowledge', ...editorFiles.map((name) => '/' + name),
      '/api/notes', '/api/notes/example', '/api/note-changes/example', '/api/actions/save_notes',
      '/api/goals', '/api/actions/approve_change', '/mcp', '/goals.js', '/goals.css',
      '/workspace', '/api/today?workspace=areas', '/api/today?workspace=history',
      '/api/actions/create_area', '/api/actions/link_area', '/api/actions/propose_change',
      '/access.json', '/run/app/env', '/%2e%2e%2frun%2fapp%2faccess.json', '/server/main.ts',
    ]) {
      for (const method of ['GET', 'POST']) {
        const res = await fetch(base + path, { method, headers: { Authorization: 'Bearer example' } });
        assert.equal(res.status, 404, path);
        assert.equal(await res.text(), '');
      }
    }
  } finally {
    server.close();
  }
  rmSync(join(root, 'review.html'));
  assert.throws(() => sample(root), { code: 'ENOENT' });
  console.log('Sample release, method restrictions, private route isolation and incomplete release checks passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
