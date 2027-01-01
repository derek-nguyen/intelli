import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { unzipSync } from 'fflate';
import {
  listAttachments,
  attach,
  uploadPart,
  download,
  readPart,
  chunkSize,
  removeAttachment,
  bundle,
} from '../server/attachments.ts';
import assert from 'node:assert/strict';
import pg from 'pg';
import { isolated } from './postgres.ts';
import { initializeCollection } from '../server/host-worker.ts';
import { verifyWebRole } from '../server/library-database.ts';
import { verifyPersonalRole } from '../server/remote.ts';

await isolated(async (studio) => {
  const { host, port, password } = studio.options;
  await studio.query('CREATE DATABASE intelli_personal');
  for (const role of [
    'studio_app',
    'intelli_personal_read',
    'intelli_personal_append',
    'intelli_personal_web',
  ])
    await studio.query('CREATE ROLE ' + role + " LOGIN PASSWORD '" + password + "'");
  const connect = (user: string) => new pg.Pool({ host, port, password, user, database: 'intelli_personal' });
  const db = connect('postgres'),
    app = connect('studio_app'),
    web = connect('intelli_personal_web'),
    read = connect('intelli_personal_read'),
    append = connect('intelli_personal_append');
  try {
    await initializeCollection(db);
    const {
      rows: [{ note }],
    } = await app.query('SELECT note FROM attachments.parents');
    assert(note);
    await initializeCollection(db);
    assert.deepEqual((await app.query('SELECT note FROM attachments.parents')).rows, [{ note }]);
    await verifyWebRole(web);
    await verifyPersonalRole(read, false);
    await verifyPersonalRole(append, true);
    for (const pool of [web, read, append])
      await assert.rejects(pool.query('SELECT * FROM attachments.content'));
    await assert.rejects(app.query('UPDATE attachments.content SET bytes=NULL'));
    const owner = { pool: app, actor: 'owner' },
      agent = { pool: app, actor: 'agent-test' };
    const bytes = randomBytes(45000),
      sha256 = createHash('sha256').update(bytes).digest('hex');
    const meta = { noteId: note, requestId: 'first', expectedVersion: 0, name: 'hero.png' };
    const chunk = (offset: number) => ({
      ...meta,
      sha256,
      size: bytes.length,
      offset,
      data: bytes.subarray(offset, offset + chunkSize).toString('base64'),
    });
    await app.query(
      "INSERT INTO agent_tokens VALUES('agent-test','test','test',true,now()+interval '1 hour')",
    );
    await app.query(
      "INSERT INTO kb_grants(owner,collection,client,capability,expires_at) SELECT 'personal','personal','agent-test',cap,now()+interval '1 hour' FROM unnest('{read,revise}'::text[]) cap",
    );
    await assert.rejects(uploadPart(agent, chunk(chunkSize)), /invalid_input/);
    assert.deepEqual(await uploadPart(agent, chunk(0)), { version: 0, nextOffset: chunkSize });
    assert.deepEqual(await uploadPart(agent, chunk(0)), { version: 0, nextOffset: chunkSize });
    await assert.rejects(uploadPart(agent, { ...chunk(0), name: 'different' }), /version_conflict/);
    await assert.rejects(uploadPart(owner, chunk(chunkSize)), /invalid_input/);
    assert.equal((await listAttachments(owner, { noteId: note })).files.length, 0);
    await uploadPart(agent, chunk(chunkSize));
    await assert.rejects(
      uploadPart(agent, {
        ...chunk(2 * chunkSize),
        data: Buffer.alloc(bytes.length - 2 * chunkSize).toString('base64'),
      }),
      /invalid_input/,
    );
    const saved = await uploadPart(agent, chunk(2 * chunkSize));
    assert.deepEqual(await uploadPart(agent, chunk(2 * chunkSize)), saved);
    const ref = { noteId: note, attachmentId: saved.attachmentId };
    assert.deepEqual((await download(owner, ref)).bytes, bytes);
    assert.deepEqual(await readPart(agent, { ...ref, offset: chunkSize }), {
      offset: chunkSize,
      sha256,
      data: chunk(chunkSize).data,
      nextOffset: chunkSize * 2,
    });
    await assert.rejects(download(owner, { ...ref, noteId: randomUUID() }), /not_found/);
    await assert.rejects(attach(owner, meta, bytes), /version_conflict/);
    await assert.rejects(uploadPart(owner, { ...chunk(0), size: 26214401 }), /invalid_input/);
    await assert.rejects(attach(owner, { ...meta, name: '../test' }, bytes), /invalid_input/);
    const other = Buffer.from('<svg onload="alert(1)"/>');
    const both = await Promise.allSettled(
      ['left', 'right'].map((requestId) => attach(owner, { ...meta, requestId, expectedVersion: 1 }, other)),
    );
    assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1);
    const listing = await listAttachments(owner, { noteId: note });
    assert.equal(listing.version, 2);
    assert.deepEqual(
      listing.files.map((f) => f.name),
      ['hero.png', 'hero.png'],
    );
    assert.equal(listing.files[1].mime, 'application/octet-stream');
    const archive = unzipSync(await bundle(owner, { noteId: note }));
    assert.equal(
      Buffer.from(archive['note.md']).toString(),
      (await app.query('SELECT raw FROM attachments.parents')).rows[0].raw,
    );
    const manifest = JSON.parse(Buffer.from(archive['manifest.json']).toString());
    assert.equal(manifest.files.length, 2);
    assert.deepEqual(Buffer.from(archive[manifest.files[0].path]), bytes);
    assert.deepEqual(Buffer.from(archive[manifest.files[1].path]), other);
    await db.query('UPDATE attachments.content SET bytes=$2 WHERE id=$1', [ref.attachmentId, other]);
    await assert.rejects(bundle(owner, { noteId: note }), /unavailable/);
    await db.query('DELETE FROM attachments.content WHERE id=$1', [ref.attachmentId]);
    await assert.rejects(bundle(owner, { noteId: note }), /not_found/);
    const removal = { ...ref, expectedVersion: 2, requestId: 'remove' };
    assert.deepEqual(await removeAttachment(agent, removal), await removeAttachment(agent, removal));
    await assert.rejects(download(owner, ref), /not_found/);
    assert.equal((await listAttachments(owner, { noteId: note })).files.length, 1);
    await uploadPart(agent, { ...chunk(0), expectedVersion: 3, requestId: 'pending' });
    await assert.rejects(
      removeAttachment(agent, {
        noteId: note,
        attachmentId: listing.files[1].id,
        expectedVersion: 3,
        requestId: 'pending',
      }),
      /version_conflict/,
    );
    await db.query("UPDATE attachments.parts SET created=now()-interval '25 hours'");
    await assert.rejects(
      uploadPart(agent, { ...chunk(chunkSize), expectedVersion: 3, requestId: 'pending' }),
      /version_conflict/,
    );
    await app.query("DELETE FROM kb_grants WHERE client='agent-test'");
    await assert.rejects(
      uploadPart(agent, { ...chunk(chunkSize), expectedVersion: 3, requestId: 'pending' }),
      /forbidden/,
    );
    await assert.rejects(listAttachments(agent, { noteId: note }), /forbidden/);
    await db.query('UPDATE kb_collections SET stale=true');
    await assert.rejects(listAttachments(owner, { noteId: note }), /not_found/);
  } finally {
    await Promise.all([app, web, db, read, append].map((p) => p.end()));
  }
});
