import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, copyFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { wire } from './wire.ts';
import { connect, seed, scenario, vault } from './test-db.ts';
import { remote } from '../../server/remote.ts';
import { knowledgeTools as tools, type Job } from '../../server/knowledge.ts';
import { publish } from '../../server/publisher.ts';
import { bound } from '../../server/remote-access.ts';
import { checkGate, reviewAction, remoteAuthorized } from '../../server/knowledge-cli.ts';
import { decision, preview, confirmation } from '../../server/owner-review.ts';
import { git, head, refresh } from '../../server/vault.ts';
import { z } from 'zod';

let done = false;
process.on('exit', () => {
  if (!done) process.exitCode = 1;
});
const ok = (name: string, label: string) => console.log('WRITE', name, '—', label);
const admin = connect();
try {
  await admin.query("CREATE DATABASE writes");
} finally {
  await admin.end();
}
const db = connect('writes'),
  pool = scenario('writes'),
  seedRepo = vault(),
  outside = vault(true);
const root = seedRepo.config.repo;
const v = {
  owner: 'studio',
  collection: 'lab',
  repo: join(root, 'scratch.git'),
  gate: join(root, 'gate'),
  synthetic: true as const,
  authority: 'remote' as const,
};
const approvals = join(root, 'decisions');
const mode = async (m: string) => {
  await db.query('UPDATE scenario.inputs SET mode=$1', [m]);
};
// Known dummy literal from the proxy's tests, held only in this process.
const dummy = 'a'.repeat(64),
  auth = 'Bearer ' + dummy;
const client = 'composio-lab';
let enabled = true,
  expiry = '2099-01-01T00:00:00Z',
  collection = 'lab';
const binding = () => ({
  enabled,
  owner: v.owner,
  audience: 'intelli-mcp',
  clients: [{ id: client, token: dummy, expiresAt: expiry }],
});
const scope = () => ({ clientId: client, knowledge: collection });
const permitted = (job: Job) =>
  remoteAuthorized(job, (owner, clientId, name) => bound(owner, clientId, name, binding(), scope()));
const run = () =>
  publish(pool, v, {
    authorized: permitted,
    check: (stage, repo, sha, job) => checkGate(v, job, stage, repo, sha, approvals),
  });
const jobBy = async (id: string) =>
  (await db.query<Job>('SELECT * FROM kb_requests WHERE id=$1', [id])).rows[0];
try {
  await seed(db);
  // The deployed gate permits only simple edited paths. Retain the space in the source citation.
  git(root, 'mv', 'wiki/Pilot brief.md', 'wiki/Pilot.md');
  const base = seedRepo.commit();
  git(root, 'clone', '-q', '--no-local', '--bare', root, v.repo);
  git(v.repo, 'remote', 'remove', 'origin');
  assert.equal(git(v.repo, 'remote'), '');
  copyFileSync('tests/reviewed/gate.fixture', v.gate);
  chmodSync(v.gate, 0o700);
  mkdirSync(approvals, { mode: 0o700 });
  await refresh(pool, v);
  await outside.refresh(pool);
  const fallback = await wire(remote(pool, null, binding, scope, true));
  try {
    const reader = await fallback.client(auth);
    try {
      assert(!(await reader.listTools()).tools.some((t) => t.name === 'save_notes'));
      assert.deepEqual(
        (await reader.callTool({ name: 'save_notes', arguments: {} })).structuredContent,
        {
          code: 'forbidden',
        },
      );
    } finally {
      await reader.close();
    }
  } finally {
    await fallback.close();
  }
  const w = await wire(remote(pool, pool, binding, scope, true));
  try {
    const probe = async (header: string, status: number, origin?: string) => {
      const r = await w.raw('/mcp', {
        method: 'POST',
        headers: { authorization: header, ...(origin ? { origin } : {}) },
      });
      assert.equal(r.status, status);
    };
    await probe('', 401);
    await probe('Bearer unrelated', 401);
    await probe(auth, 403, 'https://example.invalid');
    expiry = '2001-01-01T00:00:00Z';
    await probe(auth, 401);
    expiry = '2099-01-01T00:00:00Z';
    let c = await w.client(auth);
    try {
      const api = async (path: string, body?: object) => {
        const response = await w.raw('/api/v1/' + path, {
          headers: { authorization: auth, 'content-type': 'application/json' },
          method: body ? 'POST' : 'GET', body: JSON.stringify(body),
        });
        return response.json();
      };
      const caps = await api('capabilities');
      assert.deepEqual(caps.operations, ['capture', 'revise']);
      assert(!caps.tools.includes('list_recent_notes'));
      const names = async () => (await c.listTools()).tools.map((x) => x.name);
      const list = await names();
      assert(
        list.includes('get_today') && list.includes('save_notes') && list.includes('get_note_change'),
      );
      assert(!list.some((n) => /approve|confirm|review|record_progress|propose_change/.test(n)));
      const shape = (await c.listTools()).tools.find((x) => x.name === 'save_notes')!.inputSchema;
      assert(['pins', 'hold', 'snapshot'].every((n) => shape.required?.includes(n)));
      assert.equal((shape.properties?.hold as {const?: boolean}).const, true);
      assert.equal(shape.additionalProperties, false);
      const okCall = async (name: keyof typeof tools, args: Record<string, unknown>) => {
        const res = await c.callTool({ name, arguments: args });
        assert(!res.isError, JSON.stringify(res.structuredContent));
        assert.deepEqual(
          JSON.parse(
            z.object({ text: z.string() }).parse(z.array(z.unknown()).parse(res.content)[0]).text,
          ),
          res.structuredContent,
        );
        return res.structuredContent;
      };
      const deny = async (name: string, args: Record<string, unknown>, code: string) => {
        const r = await c.callTool({ name, arguments: args });
        assert(r.isError);
        assert.deepEqual(r.structuredContent, { code });
      };
      const save = async (args: Record<string, unknown>) =>
        tools.save_notes.output.parse(await okCall('save_notes', args));
      const status = async (id: string) =>
        tools.get_note_change.output.parse(await okCall('get_note_change', { id }));
      const read = async (id: string, revision: string) => {
        const n = tools.get_note.output.parse(
          await okCall('get_note', { id, revision, view: 'markdown', limit: 10 }),
        );
        assert('markdown' in n && !n.stale && n.revision === revision && !n.nextCursor);
        return n;
      };
      const search = async (pattern: string) =>
        tools.search_notes.output.parse(
          await okCall('search_notes', { query: 'Ledger pilot', pattern, scope: 'all', limit: 8 }),
        );
      ok(
        'auth',
        'real backend bearer and discovery, anonymous, unrelated, expired and Origin denied, no approval tool',
      );
      assert(!list.includes('list_recent_notes'));
      const hits = await search('controller|Ledger pilot');
      assert.equal(hits.snapshot, base);
      assert.equal(hits.status, 'complete');
      const source = hits.items.find((x) => x.title === 'Buyer interview')!;
      const brief = hits.items.find((x) => x.title === 'Ledger pilot')!;
      const { id, revision, start, end } = source;
      const pin = { id, revision, start, end };
      const proof = await read(id, revision);
      assert.equal(proof.markdown.slice(start, end), source.text);
      assert.match(source.text!, /controller.*180/);
      const original = await read(brief.id, brief.revision);
      const other = (await db.query("SELECT id FROM kb_revisions WHERE collection='outside' LIMIT 1"))
        .rows[0].id;
      await deny('get_note', { id: other, view: 'markdown' }, 'not_found');
      const capture = {
        requestId: 'demo-1',
        reason: 'Buyer interview follow-up',
        expectedVersion: 0,
        hold: true,
        snapshot: base,
        pins: [pin],
        edits: [
          {
            op: 'capture',
            expectedVersion: 0,
            captureId: 'demo-1',
            title: 'Pilot follow-up',
            text: 'Prepare a Ledger pilot demo. No price was accepted.',
          },
        ],
      };
      const fix = {
        requestId: 'fix-1',
        reason: 'Correct the pilot brief from the buyer interview',
        expectedVersion: original.version,
        hold: true,
        snapshot: base,
        pins: [pin],
        edits: [
          {
            op: 'revise',
            expectedVersion: original.version,
            id: brief.id,
            revision: brief.revision,
            before: 'The budget owner is unknown.',
            after: 'The buyer says the controller approves spending.',
            evidence: [id],
          },
        ],
      };
      await deny('save_notes', { ...capture, hold: false }, 'invalid_input');
      await deny('save_notes', { ...capture, hold: undefined }, 'invalid_input');
      await deny('save_notes', { ...capture, approved: true }, 'invalid_input');
      await db.query(
        "UPDATE kb_collections SET checked_at=now()-interval '2 minutes' WHERE collection='lab'",
      );
      await deny('save_notes', capture, 'unavailable');
      await refresh(pool, v);
      await deny('save_notes', { ...capture, collection: 'outside' }, 'invalid_input');
      await deny('save_notes', { ...capture, pins: [{ ...pin, id: other }] }, 'not_found');
      await deny(
        'save_notes',
        { ...capture, pins: [{ ...pin, revision: 'f'.repeat(40) }] },
        'version_conflict',
      );
      await deny('save_notes', { ...fix, pins: [] }, 'invalid_input');
      await deny('save_notes', { ...fix, pins: [{ ...pin, end: start }] }, 'invalid_input');
      await deny(
        'save_notes',
        { ...fix, edits: [{ ...fix.edits[0], before: 'missing' }] },
        'version_conflict',
      );
      await deny('approve', { approved: true }, 'forbidden');
      await mode('read');
      assert(!(await names()).includes('save_notes'));
      await deny('save_notes', capture, 'forbidden');
      await mode('capture');
      await deny('save_notes', fix, 'forbidden');
      await mode('full');
      assert.equal((await db.query('SELECT * FROM kb_requests')).rowCount, 0);
      ok(
        'denials',
        'cross-collection, false or absent hold, fake confirmation, invalid evidence/revision/span and insufficient rights rejected before enqueue',
      );
      assert.equal((await api('actions/save_notes', { ...capture, approved: true })).code, 'invalid_input');
      assert.equal((await api('actions/save_notes', { ...capture, hold: false })).code, 'invalid_input');
      assert.equal((await api('actions/save_notes', { ...fix, pins: [] })).code, 'invalid_input');
      assert.equal((await api('notes?query=Ledger&scope=all')).snapshot, base);
      assert.equal((await api('notes/' + id)).revision, revision);
      const ticket = tools.save_notes.output.parse(await api('actions/save_notes', capture));
      assert.deepEqual(await api('note-changes/' + ticket.id), ticket);
      assert.equal(ticket.status, 'queued');
      assert.equal((await save(capture)).id, ticket.id);
      await deny('save_notes', { ...capture, reason: 'changed' }, 'version_conflict');
      await run();
      const held = async (ticketId: string) => {
        const receipt = await status(ticketId);
        assert.equal(receipt.status, 'held', JSON.stringify(receipt.history));
        const job = await jobBy(ticketId);
        const candidate = receipt.history.at(-1)!.candidate!;
        const p = preview(v, job, candidate);
        assert.deepEqual(p.payload.pins, [pin]);
        assert.equal(p.files.length, 1);
        return { job, candidate, p, path: join(approvals, ticketId + '.json') };
      };
      const first = await held(ticket.id);
      assert.equal(first.p.files[0].before, null);
      assert.equal(first.p.files[0].path, 'inbox/demo-1.md');
      assert(first.p.files[0].after.endsWith(capture.edits[0].text));
      assert.throws(() => confirmation(first.p, 'approve', 'wrong'));
      const review = (action: string, fingerprint: string) =>
        reviewAction(pool, v, { authorized: permitted }, action, first.job.id, fingerprint);
      assert.deepEqual(await review('preview', ''), first.p);
      await mode('read');
      await assert.rejects(review('approve', first.p.fingerprint));
      await mode('full');
      await assert.rejects(review('approve', 'wrong'));
      const signed = await review('approve', first.p.fingerprint);
      const put = (path: string, value: unknown) =>
        writeFileSync(path, JSON.stringify(value), { mode: 0o600 });
      for (const wrong of [
        { until: 0 },
        { candidate: base },
        { job: '00000000-0000-4000-8000-000000000000' },
        { fingerprint: '0'.repeat(64) },
      ]) {
        put(first.path, { ...signed, ...wrong });
        assert.equal(decision(v, first.job, first.candidate, approvals), 'pending');
      }
      await run();
      assert.equal(head(v), base);
      assert.equal((await status(ticket.id)).status, 'held');
      ok(
        'preview',
        'exact before/after, pin and reason persisted, mismatched, expired or missing operator decision never publishes',
      );
      const readback = async (t: typeof first) => {
        const receipt = await status(t.job.id);
        assert.equal(receipt.status, 'verified', JSON.stringify(receipt.history));
        const last = receipt.history.at(-1)!;
        assert.equal(last.revision, t.candidate);
        assert.equal(last.candidate, t.candidate);
        assert.equal(last.ids?.length, 1);
        const n = await read(last.ids![0], t.candidate);
        assert.equal(n.markdown, t.p.files[0].after);
        assert.equal(n.path, t.p.files[0].path);
        const h = tools.get_note.output.parse(
          await okCall('get_note', { id: n.id, view: 'history', limit: 10 }),
        );
        assert('items' in h);
        const entry = z
          .array(
            z.object({
              revision: z.string(),
              publication: z
                .object({ client: z.string(), reason: z.string(), receiptId: z.string() })
                .optional(),
            }),
          )
          .parse(h.items)
          .find((x) => x.revision === t.candidate);
        assert.equal(entry?.publication?.receiptId, t.job.id);
        assert.equal(entry?.publication?.client, client);
        assert.equal(entry?.publication?.reason, t.job.payload.reason);
        return n;
      };
      put(first.path, signed);
      await run();
      await c.close();
      c = await w.client(auth);
      const captured = await readback(first);
      assert((await search('Prepare a Ledger')).items.some((x) => x.id === captured.id));
      assert.equal((await save(capture)).status, 'verified');
      await run();
      assert.equal(head(v), first.candidate);
      ok(
        'capture',
        'held to verified, exact Markdown and publication history via reconnected MCP, refreshed search and identical replay',
      );
      await deny('save_notes', fix, 'version_conflict');
      const corrected = { ...fix, snapshot: first.candidate };
      const edit = tools.save_notes.output.parse(await api('actions/save_notes', corrected));
      await run();
      const second = await held(edit.id);
      assert.equal(second.p.files[0].before, original.markdown);
      assert(
        second.p.files[0].after.startsWith(
          original.markdown.replace(fix.edits[0].before, fix.edits[0].after),
        ),
      );
      assert.match(
        second.p.files[0].after,
        /Amended .*Correct the pilot brief.*\[\[sources\/Buyer%20interview\]\]/,
      );
      put(second.path, confirmation(second.p, 'approve', second.p.fingerprint));
      await run();
      const correctedNote = await readback(second);
      assert.equal(correctedNote.id, brief.id);
      const links = tools.get_note.output.parse(
        await okCall('get_note', { id: brief.id, view: 'links', limit: 10 }),
      );
      assert(
        'links' in links &&
          links.links.some(
            (link) =>
              link.id === id && link.revision === revision && link.target === 'sources/Buyer interview',
          ),
      );

      assert.equal(correctedNote.version, original.version + 1);
      assert.equal((await read(brief.id, brief.revision)).markdown, original.markdown);
      assert.equal((await read(id, revision)).markdown, proof.markdown);
      assert.equal((await save(corrected)).id, edit.id);
      await deny(
        'save_notes',
        { ...fix, snapshot: second.candidate, requestId: 'stale-target' },
        'version_conflict',
      );
      assert(
        (await search('controller')).items.some(
          (x) => x.id === brief.id && x.revision === second.candidate,
        ),
      );
      ok(
        'correction',
        'verified amendment and linked evidence, exact current and historical reads, stale snapshot and target blocked',
      );
      const another = (name: string) => ({
        ...capture,
        snapshot: head(v),
        requestId: name,
        edits: [{ ...capture.edits[0], captureId: name, text: 'Another ' + name }],
      });
      const rejected = await save(another('decline'));
      await run();
      const no = await held(rejected.id);
      put(no.path, confirmation(no.p, 'reject', no.p.fingerprint));
      await run();
      assert.equal((await status(no.job.id)).status, 'rejected');
      assert.equal(head(v), second.candidate);
      const revoked = await save(another('withdraw'));
      await run();
      const stop = await held(revoked.id);
      put(stop.path, confirmation(stop.p, 'approve', stop.p.fingerprint));
      await mode('replaced');
      await run();
      assert.equal(head(v), second.candidate);
      await deny('get_note_change', { id: ticket.id }, 'forbidden');
      await deny('save_notes', corrected, 'forbidden');
      await mode('full');
      assert.equal((await status(revoked.id)).status, 'revoked');
      await mode('off');
      await deny('get_note', { id, revision, view: 'markdown' }, 'forbidden');
      await mode('full');
      collection = 'outside';
      assert(!(await names()).includes('get_note'));
      await deny('get_note_change', { id: ticket.id }, 'forbidden');
      collection = 'lab';
      enabled = false;
      await probe(auth, 401);
      enabled = true;
      ok(
        'revocation',
        'operator rejection, post-confirmation grant replacement, old receipt/retry, cached read, other delegation and disabled bearer',
      );
      const stale = await save(another('race'));
      await run();
      const conflict = await held(stale.id);
      put(conflict.path, confirmation(conflict.p, 'approve', conflict.p.fingerprint));
      const moved = git(
        v.repo,
        'commit-tree',
        git(v.repo, 'rev-parse', 'main^{tree}'),
        '-p',
        head(v),
        '-m',
        'test: concurrent base movement',
      );
      git(v.repo, 'update-ref', 'refs/heads/main', moved, second.candidate);
      await run();
      assert.equal(head(v), moved);
      assert.equal((await status(stale.id)).status, 'conflict');
      assert.throws(() => preview(v, conflict.job, conflict.candidate));
      assert.equal(
        (await db.query("SELECT * FROM kb_journal WHERE event->>'status'='verified'")).rowCount,
        2,
      );
      assert.equal((await db.query('SELECT * FROM public.kb_grants')).rowCount, 0);
      assert.equal(head(outside.config), outside.initial);
      ok(
        'conflict',
        'base movement after confirmation, exactly two verified receipts, no persisted authorizations, outside repository unchanged',
      );
    } finally {
      await c.close();
    }
  } finally {
    await w.close();
  }
} finally {
  await pool.end();
  await db.end();
  outside.close();
  seedRepo.close();
}
ok('cleanup', 'scratch repositories, sockets and database clients closed');
console.log('WRITE-COMPLETE 8/8');
done = true;
