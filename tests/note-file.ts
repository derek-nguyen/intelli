import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { download, upload, withRetries } from '../scripts/note-file.ts';

const note = randomUUID();
const id = randomUUID();
const data = randomBytes(16385);
const sha256 = createHash('sha256').update(data).digest('hex');
const file = { id, size: data.length, sha256 };
async function workspace(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'intelli-transfer-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('lost publication response retries exactly and verifies a fresh listing', async (t) => {
  const path = join(await workspace(t), 'file.bin');
  await writeFile(path, data);
  const chunks: Record<string, unknown>[] = [];
  let listed = 0;
  const call = withRetries(async (name, args) => {
    assert.equal(args.noteId, note);
    if (name === 'list_note_attachments')
      return listed++ ? { version: 4, files: [file] } : { version: 3, files: [] };
    assert.equal(name, 'upload_note_attachment');
    assert.equal(args.expectedVersion, 3);
    assert.equal(args.name, 'file.bin');
    chunks.push({ ...args });
    if (chunks.length === 1) return { nextOffset: 16384, version: 3 };
    if (chunks.length === 2) throw new StreamableHTTPError(504, 'lost reply');
    return { attachmentId: id, version: 4 };
  });
  const result = await upload(call, note, path);
  assert.equal(result.attachmentId, id);
  assert.equal(listed, 2);
  assert.equal(chunks.length, 3);
  assert.deepEqual(chunks[1], chunks[2]);
  assert.equal(chunks[0].requestId, chunks[1].requestId);
  assert.deepEqual(Buffer.concat(chunks.slice(0, 2).map((c) => Buffer.from(String(c.data), 'base64'))), data);
});

test('bound retries and never rebase a conflicting upload', async (t) => {
  const path = join(await workspace(t), 'file.bin');
  await writeFile(path, data);
  for (const [error, count] of [
    [new StreamableHTTPError(503, 'busy'), 3],
    [Error('version_conflict'), 1],
  ] as const) {
    let calls = 0;
    await assert.rejects(
      upload(
        withRetries(async () => {
          calls++;
          throw error;
        }),
        note,
        path,
        { requestId: randomUUID(), expectedVersion: 0 },
      ),
      error,
    );
    assert.equal(calls, count);
  }
  await assert.rejects(
    upload(
      async (name) =>
        name === 'list_note_attachments' ? { version: 1, files: [] } : { version: 2, attachmentId: id },
      note,
      path,
    ),
    /could not be verified/,
  );
});

test('refuse incomplete and corrupt transfers and leave existing files untouched', async (t) => {
  const dir = await workspace(t);
  const dest = join(dir, 'out.bin');
  const read = (patch: object) => async (name: string, args: Record<string, unknown>) => {
    if (name === 'list_note_attachments') return { version: 1, files: [file] };
    assert.equal(name, 'read_note_attachment');
    assert.equal(args.attachmentId, id);
    const offset = Number(args.offset);
    return {
      offset,
      sha256,
      data: data.subarray(offset, offset + 16384).toString('base64'),
      nextOffset: offset === 0 ? 16384 : null,
      ...patch,
    };
  };
  for (const patch of [{ nextOffset: null }, { offset: 42 }, { data: 'AQ==' }, { sha256: 'other' }])
    await assert.rejects(download(read(patch), note, id, dest), /Invalid download/);
  const changed = Buffer.from(data);
  changed[0] ^= 1;
  await assert.rejects(
    download(
      async (name, args) =>
        read(args.offset === 0 ? { data: changed.subarray(0, 16384).toString('base64') } : {})(name, args),
      note,
      id,
      dest,
    ),
    /checksum/,
  );
  assert.deepEqual(await readdir(dir), []);
  await writeFile(dest, 'original');
  await assert.rejects(download(read({}), note, id, dest), { code: 'EEXIST' });
  assert.equal(await readFile(dest, 'utf8'), 'original');
  assert.deepEqual(await readdir(dir), ['out.bin']);
});
