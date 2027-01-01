import './scan.ts';
import { exerciseDiagrams } from './diagrams.ts';
import { blocks } from '../src/ui/knowledge/document.ts';
import { mermaid, presets, type Kind } from '../src/ui/knowledge/codec.ts';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type pg from 'pg';
import { app } from '../server/main.ts';
import { remote, verifyRole } from '../server/remote.ts';
import { currentSQL, refresh, exportVault, git, head, tree, gitBytes, stale } from '../server/vault.ts';
import { encoder } from '../server/embedding.ts';
import { grants, key, knowledge, knowledgeTools, required } from '../server/knowledge.ts';
import { hybrid, page, searchInput } from '../server/retrieval.ts';
import { publish, type Policy } from '../server/publisher.ts';
import { markdown, resolveLinks, type Note } from '../server/markdown.ts';
import { fixture } from './vault.ts';
import { isolated, encryptedCopy } from './postgres.ts';
import { evaluate, verifyComparison, type Question, type Row } from '../scripts/recall-score.ts';

function exerciseComparisonReceipts() {
  const request = { number: 17, task: 'synthetic-recall', base: 'base-revision', head: 'head-revision' };
  const pins = {
    suite: 'synthetic-suite', harness: 'synthetic-harness',
    sizes: { development: 1, native: 1, fresh: 1, indirect: 1, validation: 2 },
  };
  const path = 'wiki/Beacon.md';
  const note: Note = {
    path, id: 'beacon', revision: 'snapshot', version: 1, recorded: '',
    document: markdown(path, 'Beacon signal.\n\nHarbor light.'),
  };
  const cases: Question[] = [
    { suite: 'development', scope: 'compiled', expected: [path], terms: ['absent'], k: 1 },
    { suite: 'fresh', scope: 'compiled', expected: [], terms: [], k: 1 },
    { suite: 'indirect', scope: 'compiled', expected: [], terms: [], k: 1 },
  ];
  const hits: Row = { ms: 30000, hits: [[0, 0], [0, 1]] };
  const empty: Row = { ms: 0, hits: [] };
  const baseline = [hits, empty, hits];
  const receipt = (nearby: Row[], expanded?: Row[]) => ({
    ...request, kind: 'factory', suite: pins.suite, harness: pins.harness, baseline_retries: 0,
    ...evaluate([note], cases, { nearby: baseline }, expanded ? { nearby, expanded } : { nearby }),
  });
  const verify = (value: unknown) => verifyComparison(value, request, pins);
  const invalid = (value: unknown) => {
    assert.throws(() => verify(value), { name: 'Error', message: 'Invalid comparison receipt' });
  };

  const pass = receipt(baseline);
  assert.equal(pass.reports.nearby.development.before.verifiedSpans, 2);
  assert.equal(verify(pass), true);
  assert.equal(verify({ ...pass, baseline_cached: true, at: '2025-01-01T00:00:00.000Z' }), true);
  assert.equal(verify({ ...pass, baseline_retries: 1, baseline_cached: false }), true);
  assert.equal(verify(receipt(baseline, baseline)), true);
  assert.equal(verify(receipt([hits, empty, empty])), true);

  // Negative cases exchange a pass and a failure without losing a candidate.
  const swapped = [hits, hits, empty];
  const regression = receipt(swapped, baseline);
  const validation = regression.reports.nearby.validation;
  assert.equal(validation.gained, 1);
  assert.equal(validation.lost, 1);
  assert.equal(validation.lostCandidates, 0);
  assert.equal(validation.before.passed, validation.after.passed);
  assert.equal(verify(regression), false);
  assert.equal(verify(receipt(baseline, swapped)), false);

  // The development candidate never satisfied the wording requirement.
  const candidateLoss = receipt(baseline, [empty, empty, hits]);
  assert.equal(candidateLoss.reports.expanded.development.lost, 0);
  assert.equal(candidateLoss.reports.expanded.development.lostCandidates, 1);
  assert.equal(verify(candidateLoss), false);
  invalid({ ...candidateLoss, regression: false });

  // A negative case cannot lose an answerable candidate.
  const mixedCases = [cases[0], cases[1], { ...cases[2], expected: [path], terms: ['absent'] }];
  const mixed = {
    ...request, kind: 'factory', suite: pins.suite, harness: pins.harness, baseline_retries: 0,
    ...evaluate([note], mixedCases, { nearby: baseline }, { nearby: baseline }),
  };
  assert.equal(verify(mixed), true);
  const mixedGroup = mixed.reports.nearby.validation;
  assert.equal(mixedGroup.after.negatives, 1);
  assert.equal(mixedGroup.after.answerable, 1);
  assert.equal(mixedGroup.before.candidates, 1);
  assert.equal(mixedGroup.after.candidates, 1);
  mixedGroup.lostCandidates = 1;
  mixed.regression = true;
  invalid(mixed);

  // A declining candidate total cannot be concealed by clearing the loss counters.
  const concealedLoss = structuredClone(candidateLoss);
  for (const name of ['development', 'native']) {
    const result = concealedLoss.reports.expanded[name];
    assert.equal(result.before.candidates, 1);
    assert.equal(result.after.candidates, 0);
    result.lostCandidates = 0;
  }
  concealedLoss.regression = false;
  invalid(concealedLoss);
  invalid({ ...regression, regression: false });
  invalid({ ...pass, regression: true });

  for (const patch of [
    { number: 18 }, { task: 'other-task' }, { base: 'other-base' }, { head: 'other-head' },
    { kind: 'other' }, { suite: 'other-suite' }, { harness: 'other-harness' },
    { baseline_retries: -1 }, { baseline_retries: 2 }, { baseline_retries: 0.5 },
    { baseline_retries: '0' }, { baseline_cached: 1 }, { baseline_cached: undefined },
    { baseline_retries: 1, baseline_cached: true }, { at: 0 }, { at: 'not-a-timestamp' },
    { at: '2025-02-30T00:00:00Z' }, { regression: 0 }, { reports: null },
    { reports: { expanded: pass.reports.nearby } },
    { reports: { ...pass.reports, unexpected: pass.reports.nearby } },
    { reports: { ...pass.reports, expanded: [] } },
  ]) invalid({ ...pass, ...patch });
  for (const value of [null, [], 'synthetic-marker', 1]) invalid(value);
  for (const field of Object.keys(pass)) {
    const incomplete = { ...pass };
    Reflect.deleteProperty(incomplete, field);
    invalid(incomplete);
  }
  const missingGroup = structuredClone(pass);
  delete missingGroup.reports.nearby.native;
  invalid(missingGroup);
  const extraGroup = structuredClone(pass);
  extraGroup.reports.nearby.unexpected = extraGroup.reports.nearby.fresh;
  invalid(extraGroup);
  assert.throws(() => verifyComparison(pass, request, {
    ...pins, sizes: { ...pins.sizes, fresh: 2 },
  }), { name: 'Error', message: 'Invalid comparison receipt' });

  const group = pass.reports.nearby.development;
  for (const field of Object.keys(group)) {
    const incomplete = structuredClone(pass);
    Reflect.deleteProperty(incomplete.reports.nearby.development, field);
    invalid(incomplete);
  }
  for (const side of ['before', 'after'] as const) {
    for (const field of Object.keys(group[side])) {
      const incomplete = structuredClone(pass);
      Reflect.deleteProperty(incomplete.reports.nearby.development[side], field);
      invalid(incomplete);
    }
    for (const patch of [
      { cases: 0 }, { answerable: 0 }, { negatives: 1 }, { passed: -1 }, { top1: 0.5 },
      { top3: 2 }, { top10: '1' }, { candidates: Number.MAX_SAFE_INTEGER + 1 },
      { evidence3: -1 }, { wording: 2 }, { supported: 2 }, { abstained: 2 },
      { verifiedSpans: 221 }, { verifiedSpans: -1 }, { verifiedSpans: 1.5 },
      { p95ms: 30001 }, { p95ms: -1 }, { p95ms: 0.5 },
      { mrr: NaN }, { mrr: Infinity }, { mrr: -0.01 }, { mrr: 1.01 }, { mrr: '1' },
    ]) {
      const malformed = structuredClone(pass);
      Object.assign(malformed.reports.nearby.development[side], patch);
      invalid(malformed);
    }
  }
  for (const patch of [
    { gained: 1 }, { lost: -1 }, { lostCandidates: 0.5 }, { demoted: 2 },
    { gained: Number.MAX_SAFE_INTEGER + 1 }, { lost: '0' },
  ]) {
    const malformed = structuredClone(pass);
    Object.assign(malformed.reports.nearby.development, patch);
    invalid(malformed);
  }

  // A measured loss must not short-circuit validation of a later mode or group.
  const lateFailure = structuredClone(regression);
  lateFailure.reports.expanded.validation.after.p95ms = 30001;
  invalid(lateFailure);
  const lateMissing = structuredClone(regression);
  delete lateMissing.reports.expanded.indirect;
  invalid(lateMissing);
  const throwing = Object.defineProperty({ ...pass }, 'task', {
    enumerable: true, get() { throw new Error('synthetic-marker'); },
  });
  invalid(throwing);
}

exerciseComparisonReceipts();

// Exercise the shared declaration boundary in the CI suite as well as snapshot preflight.
for (const invalid of [
  '---', '\uFEFF--- \t', '---\n---\n', '---\n# comment\n---\n',
  '---\ntitle: Unclosed', '---\nnot a mapping\n---\n', '---\n- item\n---\n',
  '---\n!!timestamp 2025-01-01\n---\nBody', '---\n!!binary SGVsbG8=\n---\nBody',
  '---\n!!set {beacon: null}\n---\nBody', '---\n!!omap [title: Beacon]\n---\nBody',
  '---\ntitle: [broken\n---\n', '\uFEFF--- \t\r\ntitle: [broken\r\n---\r\ntitle: Valid\r\n---\r\n',
  '---\r', '---\r---\r', '---\rtitle: Unclosed', '---\rtitle: [broken\r---\r',
  '\uFEFF--- \t\rtitle: [broken\r---\rtitle: Valid\r---\r',
  '---\ntitle: Valid\u2028---\nbody',
  'body\0text', '---\ntitle: Valid\n---\nbody\0text',
]) assert.throws(() => markdown('wiki/Harbor.md', invalid));
{
  const raw = '---\n!!map\ntitle: Beacon\ndate: !!timestamp 2025-01-01\ndata: !!binary SGVsbG8=\n---\nBody';
  const document = markdown('wiki/Harbor.md', raw);
  assert.equal(document.title, 'Beacon');
  assert.equal(document.raw, raw);
  assert.equal(document.passages[0].text, 'Body');
}
for (const raw of ['', 'Plain text', '---not YAML', ' ---\nordinary', '\n---\ntitle: Body\n---\n']) {
  const document = markdown('wiki/Harbor.md', raw);
  assert.equal(document.raw, raw);
  assert.equal(document.bodyStart, 0);
  assert.equal(document.title, 'Harbor');
}
for (const ending of ['\n', '\r\n', '\r']) {
  const header = ['\uFEFF--- \t', 'title: Beacon register', 'aliases: [Signal book]', '--- \t', ''].join(ending);
  const body = 'Beacon signal 🚢' + ending + ending + '[[sources/Quote]]';
  const raw = header + body;
  const document = markdown('wiki/Harbor.md', raw);
  assert.equal(document.raw, raw);
  assert.equal(document.title, 'Beacon register');
  assert.deepEqual(document.aliases, ['Signal book']);
  assert.equal(document.bodyStart, header.length);
  assert.equal(raw.slice(document.bodyStart), body);
  assert.equal(document.links[0].start, raw.indexOf('[[sources/Quote]]'));
  for (const passage of document.passages)
    assert.equal(raw.slice(passage.start, passage.end), passage.text);
  const later = markdown('wiki/Harbor.md', 'Ordinary text' + ending + header + body);
  assert.equal(later.bodyStart, 0);
  assert.equal(later.title, 'Harbor');
  assert.deepEqual(later.aliases, []);
}
// The tokenizer skips one initial BOM. Any further U+FEFF characters are content.
{
  const note = (path: string, raw: string): Note => ({
    path, id: path, revision: 'snapshot', version: 1, recorded: '', document: markdown(path, raw),
  });
  const quote = note('sources/Quote.md', 'Quote.');
  const link = '[[sources/Quote]]';
  for (const ending of ['\n', '\r\n', '\r']) {
    for (const header of ['', ['---', 'title: Harbor', '---', ''].join(ending)]) {
      for (const prefix of ['', '\uFEFF', '\uFEFF\uFEFF', '\uFEFF\uFEFF\uFEFF']) {
        const raw = header + prefix + 'Harbor beacon' + ending + ending + link;
        const harbor = note('wiki/Harbor.md', raw);
        resolveLinks([harbor, quote], new Set([harbor.path, quote.path]));
        const { document } = harbor;
        assert.equal(document.raw, raw);
        assert.equal(document.bodyStart, header.length);
        const text = prefix.slice(1) + 'Harbor beacon';
        const start = raw.indexOf(text, header.length);
        const linkStart = raw.indexOf(link);
        assert.deepEqual(document.passages.map((p) => [p.text, p.start, p.end]), [
          [text, start, start + text.length],
          [link, linkStart, raw.length],
        ]);
        assert.equal(document.links[0].start, linkStart);
        assert.equal(document.links[0].id, quote.id);
      }
    }
  }
}
for (const scopeName of ['sources', 'inbox'] as const) {
  const document = markdown(scopeName + '/Harbor.md', '# Heading\n\nCapture ID: body-only');
  assert.equal(document.scope, scopeName);
  assert.equal(document.captureId, undefined);
}
const f = fixture();
const v = { owner: 'studio', collection: 'lab', repo: f.repo };
const client = { id: 'composio-test', token: randomBytes(32).toString('hex'), knowledge: v.collection };
const current = () => ({ owner: v.owner, client });
const hiddenToken = randomBytes(32).toString('hex');
const expiresAt = new Date(Date.now() + 3600000).toISOString();
const config = {
  enabled: true,
  owner: v.owner,
  audience: 'intelli-mcp',
  clients: [
    { id: client.id, token: client.token, expiresAt },
    { id: 'shared-reader', token: hiddenToken, expiresAt },
  ],
};
const query = { query: 'time until delivery', pattern: 'PILOT-[0-9]+', scope: 'all' };
const policy: Policy = {
  authorized: (j) => j.client === client.id,
  check: async (stage, repo, revision) => ({ revision, decision: stage === 'review' ? 'pending' : 'pass' }),
};
const scope = [v.owner, v.collection];
const notes = async (db: pg.Pool) => (await db.query<Note>(currentSQL + ' ORDER BY r.id', scope)).rows;
let pilotRecovery: {
  pilot: Note;
  source: Note;
  previousRevision: string;
  previousMarkdown: string;
} | undefined;
const grantSQL =
  "INSERT INTO kb_grants(owner,collection,client,capability,expires_at) VALUES ('studio','lab','composio-test',$1,now()+interval '1 hour')";
const offline = {
  ...encoder,
  async encode(): Promise<number[]> {
    throw Error('disabled');
  },
};
const fetchHTTP = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  assert.ok(String(url).startsWith('http://127.0.0.1:'), 'No network model loading');
  return fetchHTTP(url, options);
};
try {
  await isolated(
    async (pool, connectAs) => {
      const password = randomBytes(32).toString('hex');
      await pool.query(
        "CREATE ROLE kb_read LOGIN PASSWORD '" +
          password +
          "';CREATE ROLE kb_append LOGIN PASSWORD '" +
          password +
          "';" +
          'GRANT SELECT ON kb_collections,kb_current,kb_revisions,kb_vectors,kb_grants,kb_requests,kb_journal,intelli_records,intelli_events TO kb_read,kb_append;' +
          'GRANT INSERT ON kb_requests,intelli_records,intelli_events TO kb_append;' +
          'GRANT USAGE ON SEQUENCE intelli_events_seq_seq TO kb_append'
      );
      const reader = connectAs('kb_read', password),
        writer = connectAs('kb_append', password);
      const reviewer = { id: 'reviewer', token: randomBytes(32).toString('hex'), reviewer: true, deal: true };
      const web = app(pool, () => ({ owner: v.owner, clients: [client, reviewer] }));
      let proposal: { id: string; expiresAt: string } | undefined;
      const rpc = remote(
        reader,
        writer,
        () => config,
        () => ({ clientId: client.id, knowledge: v.collection, proposal }), true
      );
      async function start(server: typeof web) {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        return 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
      }
      const url = await start(web),
        endpoint = await start(rpc);
      const http = (path: string, body?: object, token = client.token) =>
        fetch(url + '/api/' + path, {
          headers: {
            authorization: 'Bearer ' + token,
            'content-type': 'application/json',
          },
          method: body ? 'POST' : 'GET',
          body: JSON.stringify(body),
        });
      async function request(name?: string, args?: object, token = client.token, base = endpoint) {
        const response = await fetch(base + '/mcp', {
          method: 'POST',
          headers: {
            accept: 'application/json, text/event-stream',
            'content-type': 'application/json',
            authorization: 'Bearer ' + token,
          },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: name ? 'tools/call' : 'tools/list',
            params: name ? { name, arguments: args } : undefined,
          }),
        });
        if (name === 'list_recent_notes') {
          assert.match(response.headers.get('cache-control') ?? '', /\bno-store\b/i);
        }
        const json = await response.json();
        assert.ok(json.result, JSON.stringify(json.error));
        return json.result;
      }
      async function call(name?: string, args?: object, token = client.token) {
        const result = await request(name, args, token);
        return name ? result.structuredContent : result.tools.map((t: { name: string }) => t.name);
      }
      try {
        await verifyRole(reader, false);
        await verifyRole(writer, true);
        await pool.query('GRANT INSERT ON kb_journal TO kb_append');
        await assert.rejects(verifyRole(writer, true));
        await pool.query('REVOKE INSERT ON kb_journal FROM kb_append');
        assert.equal((await call()).length, 6);
        assert.equal((await call('search_notes', query)).code, 'forbidden');
        const recentTool = 'list_recent_notes';
        const recentBoth = async () => {
          const response = await http('recent-notes');
          assert.equal(response.status, 200);
          assert.match(response.headers.get('cache-control') ?? '', /no-store/);
          const result = knowledgeTools.list_recent_notes.output.parse((await request(recentTool, {}, client.token, url)).structuredContent);
          assert.deepEqual(await response.json(), result);
          assert.deepEqual(Object.keys(result).sort(), ['checkedAt', 'items', 'snapshot', 'stale']);
          for (const item of result.items) {
            assert.deepEqual(Object.keys(item).sort(), ['id', 'path', 'recorded', 'title']);
            assert.equal(new Date(item.recorded).toISOString(), item.recorded);
          }
          return result;
        };
        const recentError = async (status: number, code: string) => {
          const response = await http('recent-notes');
          assert.equal(response.status, status);
          assert.deepEqual(await response.json(), { code });
          assert.deepEqual((await request(recentTool, {}, client.token, url)).structuredContent, { code });
        };
        assert.ok(!(await call()).includes(recentTool));
        await recentError(403, 'forbidden');
        await pool.query(grantSQL, ['read']);
        await recentError(503, 'unavailable');
        await pool.query("DELETE FROM kb_grants WHERE owner=$1 AND collection=$2 AND client=$3 AND capability='read'", [...scope, client.id]);
        await recentError(403, 'forbidden');
        assert.equal(await refresh(pool, v), f.head);
        const all = await notes(pool);
        assert.equal(all.length, 7);
        const find = (title: string) => all.find((n) => n.document.title === title)!;
        const pilot = find('Dispatch'),
          quote = find('Quote'),
          other = find('Other');
        assert.equal(quote.document.captureId, 'quotation-1');
        assert.equal(quote.document.date, '2025-01-02');
        assert.equal(other.document.links.length, 1);
        assert.equal(other.document.links[0].id, undefined);
        assert.equal(find('Checklist').document.links.filter((l) => l.id === pilot.id).length, 2);
        assert.equal(find('Checklist').document.links[2].asset, 'assets/logo.svg');
        assert.equal(find('Checklist').document.links[3].id, quote.id);
        await pool.query(grantSQL, ['read']);
        const readTools = await call();
        assert.equal(readTools.length, 9);
        assert.ok(!readTools.includes(recentTool));
        assert.deepEqual(await call(recentTool, {}), { code: 'forbidden' });
        assert.ok(!readTools.includes('save_notes'));
        const recentDiscovery = (await request(undefined, undefined, client.token, url)).tools.find(
          (tool: { name: string }) => tool.name === recentTool
        );
        assert.ok(recentDiscovery);
        assert.equal(recentDiscovery.annotations?.readOnlyHint, true);
        console.log('Recent notes: missing snapshot, denied access and read-only discovery passed');
        assert.equal((await call(undefined, undefined, hiddenToken)).length, 6);
        assert.deepEqual(await call(recentTool, {}, hiddenToken), { code: 'forbidden' });
        assert.equal((await http('recent-notes', undefined, reviewer.token)).status, 403);
        for (const field of ['limit', 'cursor', 'query', 'scope', 'id', 'collection']) {
          assert.deepEqual((await request(recentTool, { [field]: '1' }, client.token, url)).structuredContent, { code: 'invalid_input' });
          const response = await http('recent-notes?' + field + '=1');
          assert.equal(response.status, 400);
          assert.deepEqual(await response.json(), { code: 'invalid_input' });
        }
        assert.equal((await http('recent-notes?limit=1&limit=1')).status, 400);
        assert.equal((await http('recent-notes/extra')).status, 404);
        assert.equal((await http('recent-notes', {})).status, 404);
        const expectedRecent = (rows: Note[]) => rows
          .filter(({ document }) => document.scope !== 'compiled' || document.noteType !== 'generated-housekeeping')
          .map(({ id, path, document, recorded }) => ({
            id, path, title: document.title, recorded: new Date(recorded).toISOString(),
          }))
          .sort((a, b) => Date.parse(b.recorded) - Date.parse(a.recorded) ||
            (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
          .slice(0, 20);
        const initialRecent = await recentBoth();
        assert.equal(initialRecent.snapshot, f.head);
        assert.equal(initialRecent.stale, false);
        assert.ok(initialRecent.checkedAt);
        assert.deepEqual(initialRecent.items, expectedRecent(all));
        const dispatch = initialRecent.items.find(
          (item) => item.title === 'Dispatch' && item.path === 'wiki/a/Pilot.md'
        );
        assert.ok(dispatch);
        assert.equal(dispatch.id, pilot.id);
        const openedDispatch = await call('get_note', { id: dispatch.id, view: 'markdown' });
        assert.equal(openedDispatch.id, dispatch.id);
        assert.equal(openedDispatch.path, dispatch.path);
        assert.equal(openedDispatch.title, dispatch.title);
        assert.equal(openedDispatch.snapshot, initialRecent.snapshot);
        assert.equal(openedDispatch.markdown, pilot.document.raw);
        const dispatchResponse = await http('notes/' + dispatch.id + '?view=markdown');
        assert.equal(dispatchResponse.status, 200);
        assert.deepEqual(await dispatchResponse.json(), openedDispatch);
        assert.deepEqual(await recentBoth(), initialRecent);
        assert.deepEqual(await knowledge(reader, null, current, recentTool, {}, offline), initialRecent);
        const recentMessage = await request(recentTool, {}, client.token, url);
        assert.deepEqual(recentMessage.structuredContent, initialRecent);
        for (const item of initialRecent.items) {
          assert.ok(!JSON.stringify(recentMessage.content).includes(item.path));
        }
        let principalReads = 0;
        await assert.rejects(knowledge(reader, null, () => {
          if (++principalReads === 1) return current();
          return { owner: v.owner, client: { ...client, id: 'different-reader' } };
        }, recentTool, {}), { code: 'forbidden' });
        // Capture the actual selection for a projection check, then replace the
        // still-active grant after the snapshot transaction, before delivery.
        const recentSelections: string[] = [];
        const recentColumns: string[][] = [];
        const recentQueries: string[] = [];
        let replacedRead = false;
        const rotatingReader = new Proxy(reader, {
          get(target, property) {
            if (property === 'connect') return async () => {
              const connection = await target.connect();
              return new Proxy(connection, {
                get(db, member) {
                  if (member === 'query') return async (sql: string, values?: unknown[]) => {
                    const result = await db.query(sql, values);
                    recentQueries.push(sql);
                    if (/\bkb_current\b/i.test(sql)) {
                      recentSelections.push(sql);
                      recentColumns.push(result.fields.map((field) => field.name));
                    }
                    if (sql.trim().toUpperCase() === 'COMMIT') {
                      await pool.query("DELETE FROM kb_grants WHERE owner=$1 AND collection=$2 AND client=$3 AND capability='read'", [...scope, client.id]);
                      await pool.query(grantSQL, ['read']);
                      replacedRead = true;
                    }
                    return result;
                  };
                  const value = Reflect.get(db, member, db);
                  return typeof value === 'function' ? value.bind(db) : value;
                },
              });
            };
            const value = Reflect.get(target, property, target);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
        await assert.rejects(knowledge(rotatingReader, null, current, recentTool, {}), { code: 'forbidden' });
        assert.ok(replacedRead);
        assert.equal(recentSelections.length, 1);
        assert.deepEqual(recentColumns, [['id', 'title', 'path', 'recorded']]);
        assert.doesNotMatch(recentQueries.join('\n'), /jsonb_build_object|\b(?:\w+\.)?links\b|\bkb_vectors\b/i);
        // Inspect the executed SQL, wire columns and expanded expressions. A scan
        // node may list physical table columns that the root never returns.
        const explained = await reader.query<{ 'QUERY PLAN': string }>(
          'EXPLAIN (VERBOSE, COSTS OFF) ' + recentSelections[0], scope
        );
        const recentPlan = explained.rows.map((row) => row['QUERY PLAN']).join('\n');
        assert.match(recentPlan, /\bkb_current\b/i);
        assert.match(recentPlan, /\bkb_revisions\b/i);
        for (const field of ['title', 'scope', 'noteType']) {
          assert.ok(recentPlan.includes("'" + field + "'"), field);
        }
        assert.doesNotMatch(recentPlan, /jsonb_build_object|\bkb_vectors\b/i);
        const rootOutput = explained.rows.find((row) => /^\s*Output:/.test(row['QUERY PLAN']));
        assert.ok(rootOutput, 'Expected a verbose output projection for recent notes');
        assert.match(rootOutput['QUERY PLAN'], /'title'/);
        assert.doesNotMatch(rootOutput['QUERY PLAN'], /\b(?:\w+\.)?links\b|\braw\b|\bpassages\b/i);
        assert.deepEqual(await recentBoth(), initialRecent);
        console.log('Recent notes: transport parity, exact read, projection and changed grant passed');
        assert.equal((await call('get_note', { id: pilot.id }, hiddenToken)).code, 'forbidden');
        const hits = await call('search_notes', query);
        assert.equal(hits.status, 'complete', JSON.stringify(hits).slice(0, 200));
        assert.deepEqual(hits, await (await http('notes?' + new URLSearchParams(query))).json());
        type Hit = { id: string; text: string; matchedBy: string[]; start: number };
        const searchTerms = { query: query.query, pattern: query.pattern };
        const defaultHits = await call('search_notes', searchTerms);
        const compiledHits = await call('search_notes', { ...searchTerms, scope: 'compiled' });
        const inboxHits = await call('search_notes', { ...searchTerms, scope: 'inbox' });
        const idea = find('Idea');
        const reminder = find('Reminder');
        const isReminder = (h: Hit) =>
          h.id === reminder.id && h.text.includes('month and a half') && h.matchedBy.join() === 'semantic';
        const isIdea = (h: Hit) =>
          h.id === idea.id && h.text.includes('PILOT-42') && h.matchedBy.join() === 'regex';
        const byPassage = (items: Hit[]) =>
          [...items].sort((a, b) => a.id.localeCompare(b.id) || a.start - b.start);
        for (const result of [defaultHits, compiledHits]) {
          assert.equal(result.status, 'complete');
          assert.ok(result.items.some(isReminder));
          assert.ok(result.items.every((h: Hit) => h.id !== idea.id));
        }
        assert.deepEqual(byPassage(defaultHits.items), byPassage(compiledHits.items));
        assert.equal(inboxHits.status, 'complete');
        assert.ok(inboxHits.items.some(isIdea));
        assert.ok(inboxHits.items.every((h: Hit) => h.id === idea.id));
        assert.ok(hits.items.some(isReminder));
        assert.ok(hits.items.some(isIdea));
        assert.equal((await pool.query('SELECT * FROM intelli_events')).rowCount, 0);
        const first = await call('search_notes', { ...query, limit: 1 });
        const pages = [...first.items];
        let cursor = first.nextCursor;
        while (cursor) {
          const p = await call('search_notes', { ...query, limit: 1, cursor });
          pages.push(...p.items);
          cursor = p.nextCursor;
        }
        assert.deepEqual(pages, hits.items);
        assert.equal(
          (await call('search_notes', { ...query, limit: 1, cursor: first.nextCursor, pattern: 'other' }))
            .code,
          'invalid_input'
        );
        const exact = await call('search_notes', { query: 'Delivery takes six weeks.' });
        assert.equal(exact.status, 'complete');
        const topHit = exact.items[0];
        assert.ok(topHit);
        assert.equal(topHit.id, pilot.id);
        assert.equal(topHit.revision, pilot.revision);
        assert.deepEqual(topHit.matchedBy, ['semantic', 'regex']);
        const citation = topHit.citations[0];
        assert.ok(citation);
        assert.equal(citation.id, quote.id);
        assert.equal(citation.revision, quote.revision);
        const citedNote = await call('get_note', {
          id: citation.id,
          revision: citation.revision,
          view: 'markdown',
        });
        assert.equal(citedNote.id, quote.id);
        assert.equal(citedNote.revision, quote.revision);
        assert.equal(citedNote.markdown, f.files[quote.path]);
        assert.equal(
          exact.items.filter((h: Hit) => h.id === pilot.id && h.start === exact.items[0].start).length,
          1
        );
        assert.equal((await call('search_notes', { query: 'C++' })).items[0].id, find('Research').id);
        assert.equal((await call('search_notes', { query: 'Turnaround' })).items[0].regexField, 'alias');
        for (const input of [
          { query: ' ' },
          { query: 'a'.repeat(513) },
          ...['[', '(?=x)', 'x'.repeat(257), ' '].map((pattern) => ({ query: 'test', pattern })),
        ]) {
          assert.deepEqual(await call('search_notes', input), { code: 'invalid_input' });
          assert.equal((await http('notes?' + new URLSearchParams(input))).status, 400);
        }
        const empty = await call('search_notes', { query: 'ZXQ98670-wombat' });
        assert.equal(empty.status, 'complete');
        assert.deepEqual(empty.items, []);
        const down = await knowledge(reader, null, current, 'search_notes', query, offline);
        assert.equal(down.status, 'degraded');
        assert.deepEqual(down.branches, { semantic: 'model_or_index_unavailable', regex: 'ok' });
        assert.ok(Array.isArray(down.items));
        down.items.forEach((item: unknown) => {
          assert.ok(item !== null && typeof item === 'object' && 'matchedBy' in item);
          assert.deepEqual(item.matchedBy, ['regex']);
        });
        assert.ok(
          down.items.some(
            (item: unknown) =>
              item !== null &&
              typeof item === 'object' &&
              'text' in item &&
              typeof item.text === 'string' &&
              item.text.includes('PILOT-42') &&
              'id' in item &&
              item.id === find('Idea').id &&
              'revision' in item &&
              item.revision === find('Idea').revision
          )
        );
        await assert.rejects(
          knowledge(
            reader,
            null,
            current,
            'search_notes',
            { ...query, limit: 1, cursor: first.nextCursor },
            offline
          ),
          { code: 'invalid_input' }
        );
        assert.equal(
          (await knowledge(reader, null, current, 'get_note', { id: pilot.id }, offline)).markdown,
          pilot.document.raw
        );
        const vectors = new Map<string, number[]>(
          (await pool.query('SELECT * FROM kb_vectors')).rows.map((r) => [r.fingerprint, r.vector])
        );
        const args = searchInput.parse(query);
        const scanDown = await hybrid(all, args, encoder, vectors, undefined, { bytes: 1, ms: 50 });
        assert.equal(scanDown.status, 'degraded');
        assert.deepEqual(scanDown.branches, { semantic: 'ok', regex: 'scan_unavailable' });
        for (const item of scanDown.items) assert.deepEqual(item.matchedBy, ['semantic']);
        assert.ok(
          scanDown.items.some(
            (item) =>
              item.text.includes('month and a half') &&
              item.id === find('Reminder').id &&
              item.revision === find('Reminder').revision
          )
        );
        await assert.rejects(hybrid(all, args, offline, vectors, undefined, { bytes: 100000, ms: 0 }), {
          code: 'unavailable',
        });
        const links = await call('get_note', { id: pilot.id, view: 'links' });
        assert.deepEqual(
          links.backlinks.map((n: Note) => n.id),
          [find('Checklist').id]
        );
        const impact = await call('get_note', {
          id: pilot.id,
          view: 'impact',
          query: 'time until delivery',
          pattern: 'six weeks',
        });
        assert.equal(impact.backlinks[0].id, find('Checklist').id);
        assert.equal(impact.items.filter((h: Hit) => h.id === find('Reminder').id).length, 2);
        assert.equal(
          (await call('get_note', { id: other.id, revision: f.first })).markdown,
          f.files[other.path]
        );
        const exported = join(f.root, 'export');
        assert.equal(exportVault(v, f.head, exported), 10);
        assert.equal(
          readdirSync(exported, { recursive: true }).filter((p) => String(p).endsWith('Pilot.md')).length,
          2
        );
        for (const path of tree(f.repo, f.head).keys())
          assert.deepEqual(readFileSync(join(exported, path)), gitBytes(f.repo, 'show', f.head + ':' + path));
        assert.throws(() => exportVault(v, f.head, exported));
        const configFile = join(f.root, 'settings.json');
        writeFileSync(
          configFile,
          JSON.stringify({ ...v, synthetic: true, authority: 'local', gate: '/bin/false' })
        );
        const runExport = (revision: string) =>
          execFileSync(
            process.execPath,
            ['server/knowledge-cli.ts', 'export', revision, join(f.root, 'cli-export')],
            { env: { PATH: process.env.PATH, INTELLI_KB_CONFIG: configFile }, stdio: 'pipe' }
          );
        assert.throws(() => runExport('main'));
        assert.match(runExport(f.first).toString(), /Exported 10/);
        assert.equal(readFileSync(join(f.root, 'cli-export', other.path), 'utf8'), f.files[other.path]);
        const hidden = { ...v, collection: 'restricted', repo: join(f.root, 'hidden.git') };
        const otherVault = join(f.root, 'other-vault');
        git(f.root, 'clone', '-q', v.repo, otherVault);
        writeFileSync(
          join(otherVault, 'secret.md'),
          '---\ntitle: PILOT-42\n---\ntime until delivery\n\n[[wiki/a/Pilot]]\n'
        );
        git(otherVault, 'add', 'secret.md');
        git(otherVault, 'commit', '-qm', 'docs: restricted evidence');
        git(f.root, 'clone', '--bare', '-q', otherVault, hidden.repo);
        await refresh(pool, hidden);
        const hiddenId = (
          await pool.query("SELECT id FROM kb_revisions WHERE collection='restricted' AND path='secret.md'")
        ).rows[0].id;
        assert.equal((await http('notes/' + hiddenId)).status, 404);
        assert.deepEqual(await recentBoth(), initialRecent);
        assert.deepEqual(await call('get_note', { id: hiddenId }), await call('get_note', { id: 'absent' }));
        assert.deepEqual(await call('get_note', { id: hiddenId, view: 'history' }), { code: 'not_found' });
        assert.deepEqual(await call('search_notes', query), hits);
        const nearbyQuery = { ...query, context: 'nearby' };
        const nearbyHits = knowledgeTools.search_notes.output.parse(await call('search_notes', nearbyQuery));
        assert.deepEqual(nearbyHits, await (await http('notes?' + new URLSearchParams(nearbyQuery))).json());
        assert.deepEqual(byPassage(nearbyHits.items.map(({ context, ...hit }) => {
          assert.ok(Array.isArray(context));
          assert.notEqual(hit.id, hiddenId);
          const source = all.find((n) => n.id === hit.id && n.revision === hit.revision);
          assert.ok(source);
          for (const p of context) assert.equal(source.document.raw.slice(p.start, p.end), p.text);
          return hit;
        })), byPassage(hits.items));
        assert.ok(nearbyHits.items.some(isIdea));
        assert.ok(nearbyHits.items.some(isReminder));
        assert.deepEqual(await call('search_notes', nearbyQuery, hiddenToken), { code: 'forbidden' });
        assert.deepEqual(await call('get_note', { id: pilot.id, context: 'nearby' }), { code: 'invalid_input' });
        const literal = await call('search_notes', { query: 'C++', context: 'nearby' });
        assert.ok(literal.items.some((h: Hit) => h.id === find('Research').id && h.matchedBy.includes('regex')));
        assert.equal(tree(v.repo, f.head).has('secret.md'), false);
        assert.deepEqual(await call('search_notes', { ...query, limit: 1 }), first);
        assert.deepEqual(await call('get_note', { id: pilot.id, view: 'links' }), links);
        await stale(pool, v);
        assert.equal((await call('search_notes', query)).stale, true);
        const staleRecent = await recentBoth();
        assert.equal(staleRecent.stale, true);
        assert.equal(staleRecent.snapshot, f.head);
        assert.deepEqual(staleRecent.items, []);
        for (let i = 0; i < 2; i++) await refresh(pool, v, offline, true);
        assert.deepEqual(await notes(pool), all);
        const rebuiltRecent = await recentBoth();
        assert.equal(rebuiltRecent.stale, false);
        assert.deepEqual(rebuiltRecent.items, initialRecent.items);
        assert.equal(rebuiltRecent.snapshot, initialRecent.snapshot);
        console.log('Recent notes: stale suppression and unchanged rebuild passed');
        assert.equal(
          (await call('search_notes', { ...query, limit: 1, cursor: first.nextCursor })).code,
          'invalid_input'
        );
        await assert.rejects(refresh(pool, v, { ...offline, version: 'new' }));
        assert.equal((await call('search_notes', query)).stale, true);
        await refresh(pool, v, { ...encoder, version: 'new' });
        assert.equal((await call('search_notes', query)).status, 'degraded');
        await refresh(pool, v);
        console.log('Hybrid recall, permissions, pagination, rebuild, exact Markdown and export passed');
        const capture = {
          op: 'capture',
          captureId: 'signed',
          expectedVersion: 0,
          title: 'Signed estimate',
          source: 'Vendor',
          date: '2025-02-01',
          text: 'Four weeks from order to arrival.',
        };
        const revise = {
          op: 'revise',
          id: pilot.id,
          revision: pilot.revision,
          expectedVersion: pilot.version,
          before: 'six weeks',
          after: 'four weeks',
          evidence: ['signed'],
        };
        const save = {
          requestId: 'correction',
          reason: 'Signed estimate',
          expectedVersion: 0,
          edits: [capture, revise],
        };
        // Direct saves, sourced captures and promotions belong to the local editor.
        // Exercise the narrower remote writer under the actual split DB roles below.
        // tests/reviewed covers both remote operations through owner confirmation.
        const send = async (input: object) => (await request('save_notes', input, client.token, url)).structuredContent;
        const receipt = (id: string) => call('get_note_change', { id });
        await pool.query(grantSQL, ['capture']);
        assert.equal((await call()).length, 10);
        assert.equal((await call('save_notes', save)).code, 'invalid_input');
        const heldCapture = {
          requestId: 'review-only',
          reason: 'Remote approval gate',
          expectedVersion: 0,
          snapshot: head(v),
          hold: true,
          pins: [],
          edits: [{op:'capture', captureId:'review-only', expectedVersion:0, title:'Held', text:'Hold me.'}],
        };
        assert.equal((await call('save_notes', {...heldCapture, hold:false})).code, 'invalid_input');
        assert.equal((await call('save_notes', {...heldCapture, approved:true})).code, 'invalid_input');
        assert.equal((await call('save_notes', {...heldCapture, edits:[revise]})).code, 'forbidden');
        assert.equal((await send(save)).code, 'forbidden');
        assert.equal((await pool.query('SELECT * FROM kb_requests')).rowCount, 0);
        const remoteJob = await call('save_notes', heldCapture);
        assert.equal(remoteJob.status, 'queued');
        assert.deepEqual(await call('save_notes', heldCapture), remoteJob);
        await publish(pool, v, policy);
        assert.equal((await receipt(remoteJob.id)).status, 'held');
        await publish(pool, v, {
          ...policy,
          check: async (stage, repo, revision) => ({ revision, decision: stage === 'review' ? 'reject' : 'pass' }),
        });
        assert.equal((await receipt(remoteJob.id)).status, 'rejected');
        assert.equal(head(v), heldCapture.snapshot);
        await pool.query(grantSQL, ['revise']);
        assert.equal(
          (await send({ ...save, edits: [capture, { ...revise, id: quote.id }] })).code,
          'forbidden'
        );
        assert.equal(
          (await send({ ...save, edits: [{ ...capture, captureId: '../file' }] })).code,
          'invalid_input'
        );
        assert.equal((await http('actions/save_notes', { ...save, reason: 'x'.repeat(34000) })).status, 413);
        const [job, retry] = await Promise.all([send(save), send(save)]);
        assert.equal(job.status, 'queued', JSON.stringify(job));
        assert.deepEqual(job, retry);
        assert.equal((await send({ ...save, reason: 'changed' })).code, 'version_conflict');
        assert.equal((await http('actions/save_notes', save)).status, 200);
        await assert.rejects(
          pool.query(
            "INSERT INTO intelli_events VALUES(DEFAULT,'studio','composio-test','correction','x',now(),'{}')"
          ),
          { code: '23505' }
        );
        await publish(pool, v, policy);
        const result = await receipt(job.id);
        assert.equal(result.status, 'verified', JSON.stringify(result));
        assert.deepEqual(result, await (await http('note-changes/' + job.id)).json());
        assert.equal(result.history.at(-1).ids.length, 2);
        assert.equal(result.reason, save.reason);
        assert.equal(result.requestedAt, job.requestedAt);
        assert.ok(Number.isFinite(Date.parse(job.requestedAt)));
        assert.deepEqual(await send(save), result);
        const amended = await call('get_note', { id: pilot.id });
        assert.match(amended.markdown, /four weeks/);
        assert.match(amended.markdown, /custom: keep # comment/);
        assert.equal(amended.links.length, 2);
        const pilotHistory = () => call('get_note', { id: pilot.id, view: 'history' });
        const publishedHistory = await pilotHistory();
        assert.equal(publishedHistory.items.length, 2);
        assert.deepEqual(publishedHistory.items[0].publication, {
          client: client.id,
          receiptId: result.id,
          requestedAt: result.requestedAt,
          verifiedAt: result.history.at(-1).recorded,
          reason: save.reason,
        });
        assert.equal(publishedHistory.items[1].publication, undefined);
        await pool.query(grantSQL.replace('composio-test', 'shared-reader'), ['read']);
        const readerHistory = await knowledge(
          reader, null, () => ({ owner: v.owner, client: { ...client, id: 'shared-reader', token: hiddenToken } }),
          'get_note', { id: pilot.id, view: 'history' }
        );
        assert.deepEqual(
          JSON.parse(JSON.stringify(readerHistory.items)),
          publishedHistory.items.map(({ publication, ...row }: Record<string, unknown>) => row)
        );
        await pool.query("DELETE FROM kb_grants WHERE client='shared-reader'");
        assert.deepEqual(await (await http('notes/' + pilot.id + '?view=history')).json(), publishedHistory);
        assert.deepEqual(git(v.repo, 'diff', '--name-only', result.base, head(v)).split('\n'), [
          'sources/signed.md', 'wiki/a/Pilot.md',
        ]);
        assert.equal(
          (await call('get_note', { id: pilot.id, revision: pilot.revision })).markdown,
          pilot.document.raw
        );
        assert.equal((await call('get_note', { id: quote.id })).markdown, quote.document.raw);
        assert.equal((await send({ ...save, requestId: 'old-base' })).code, 'version_conflict');
        assert.equal(
          (await send({ ...save, requestId: 'new-content', edits: [{ ...capture, text: 'Changed' }] })).code,
          'version_conflict'
        );
        const duplicate = await send({ ...save, requestId: 'duplicate', edits: [capture] });
        await publish(pool, v, policy);
        assert.equal((await receipt(duplicate.id)).status, 'verified');
        assert.deepEqual((await pilotHistory()).items, publishedHistory.items);
        assert.equal(head(v), amended.snapshot);
        assert.equal(readFileSync(join(f.work, 'scratch.txt'), 'utf8'), 'uncommitted draft');
        console.log('Atomic corrections, retry namespace and dated evidence passed');
        const thought = (key: string, hold = false) =>
          send({
            requestId: key,
            expectedVersion: 0,
            reason: 'Synthetic idea',
            hold,
            edits: [
              {
                op: 'capture',
                expectedVersion: 0,
                captureId: key,
                title: 'Idea ' + key,
                text: 'Private marker ' + key,
              },
            ],
          });
        const held = await thought('held', true);
        await publish(pool, v, policy);
        assert.equal((await receipt(held.id)).status, 'held');
        assert.equal(head(v), amended.snapshot);
        assert.equal(
          (await call('search_notes', { query: 'Private marker held', scope: 'inbox' })).items.some(
            (item: Hit) => item.text.includes('marker held')
          ),
          false
        );
        await publish(pool, v, {
          ...policy,
          check: async (stage, repo, revision) => ({
            revision,
            decision: stage === 'review' ? 'reject' : 'pass',
            feedback: 'Requires a source',
          }),
        });
        assert.equal((await receipt(held.id)).history.at(-1).feedback, 'Requires a source');
        assert.equal((await receipt(held.id)).status, 'rejected');
        const denied = await thought('invalid');
        await publish(pool, v, {
          ...policy,
          check: async (stage, repo, revision) => ({ revision, decision: 'reject' }),
        });
        assert.equal((await receipt(denied.id)).status, 'rejected');
        assert.equal(git(v.repo, 'for-each-ref', 'refs/heads/intelli/' + denied.id), '');
        const replaced = await thought('altered');
        await publish(pool, v, {
          ...policy,
          check: async (stage, repo, revision, job) => {
            if (stage === 'branch')
              git(repo, 'update-ref', 'refs/heads/intelli/' + job.id, job.base, revision);
            return { revision, decision: 'pass' };
          },
        });
        assert.equal((await receipt(replaced.id)).status, 'conflict');
        assert.equal(head(v), amended.snapshot);
        const revoke = async () => {
          await pool.query("DELETE FROM kb_grants WHERE capability='capture'");
        };
        for (const stage of ['validate', 'branch']) {
          const revoked = await thought('revoke-' + stage);
          await publish(pool, v, {
            ...policy,
            check: async (phase, repo, revision) => {
              if (phase === stage) await revoke();
              return { revision, decision: 'pass' };
            },
          });
          assert.equal((await receipt(revoked.id)).code, 'forbidden');
          assert.equal((await thought('revoke-' + stage)).code, 'forbidden');
          if (stage === 'validate')
            assert.equal(git(v.repo, 'for-each-ref', 'refs/heads/intelli/' + revoked.id), '');
          assert.equal(head(v), amended.snapshot);
          const redacted = await pilotHistory();
          assert.equal(redacted.items.length, 2);
          assert.equal(redacted.items[0].publication, undefined);
          await pool.query(grantSQL, ['capture']);
          assert.equal((await pilotHistory()).items[0].publication, undefined);
          assert.equal((await receipt(revoked.id)).code, 'forbidden');
        }
        const competing = await thought('competing');
        f.git('fetch', '-q', 'origin', 'main');
        f.git('merge', '--ff-only', 'FETCH_HEAD');
        f.git('mv', 'wiki/Other.md', 'wiki/Moved.md');
        f.git('rm', 'wiki/b/Pilot.md');
        f.put(
          'wiki/Reminder.md',
          '---\ntitle: Disagreement\nconflicting: true\n---\nSources disagree about dispatch.\n\n[[sources/Quote]] and [[sources/signed]]\n'
        );
        f.git('add', 'wiki/Reminder.md');
        f.git('commit', '-qm', 'docs: user edit');
        f.git('push', '-q', 'origin', 'main');
        let encoded = 0;
        await publish(pool, v, policy, {
          ...encoder,
          async encode(text) {
            encoded++;
            return encoder.encode(text);
          },
        });
        assert.ok(encoded > 0 && encoded <= 2);
        assert.equal((await receipt(competing.id)).status, 'conflict');
        const moved = await call('get_note', { id: other.id, view: 'history' });
        assert.equal(moved.items[0].path, 'wiki/Moved.md');
        assert.equal(moved.items[1].path, 'wiki/Other.md');
        const movedRecent = await recentBoth();
        assert.deepEqual(movedRecent.items, expectedRecent(await notes(pool)));
        assert.deepEqual(movedRecent.items.filter((item) => item.id === other.id).map((item) => item.path), ['wiki/Moved.md']);
        assert.ok(!movedRecent.items.some((item) => item.id === find('Research').id));
        const afterRename: string = moved.items[0].revision;
        const beforeRename: string = moved.items[1].revision;
        assert.notEqual(beforeRename, afterRename);
        const expectedMarkdown = f.files['wiki/Other.md'] + '\nA historical edit.\n';
        for (const [revision, path] of [
          [beforeRename, 'wiki/Other.md'],
          [afterRename, 'wiki/Moved.md'],
        ] as const) {
          const note = await call('get_note', { id: other.id, revision });
          assert.equal(note.id, other.id);
          assert.equal(note.revision, revision);
          assert.equal(note.path, path);
          assert.equal(note.markdown, expectedMarkdown);
        }
        assert.equal((await call('get_note', { id: find('Research').id })).code, 'not_found');
        assert.ok(
          !(await call('search_notes', { query: 'C++' })).items.some(
            (item: Hit) => item.id === find('Research').id
          )
        );
        assert.equal((await call('search_notes', { query: 'Sources disagree' })).items[0].conflicting, true);
        const before = head(v);
        const pending = await thought('resume');
        await publish(pool, v, {
          ...policy,
          check: async (stage, repo, revision) => ({
            revision: stage === 'branch' ? f.head : revision,
            decision: 'pass',
          }),
        });
        const pendingState = await receipt(pending.id);
        assert.equal(pendingState.status, 'pending');
        assert.equal(head(v), before);
        // A successful merge with a lost response must be recovered from Git.
        const commit = pendingState.history.at(-1).candidate;
        git(f.repo, 'update-ref', 'refs/heads/main', commit, before);
        await publish(pool, v, {
          ...policy,
          check: async (stage, repo, revision) => ({ revision, decision: 'reject' }),
        });
        assert.equal((await receipt(pending.id)).status, 'merged');
        assert.equal((await call('search_notes', query)).stale, true);
        await publish(pool, v, policy, offline);
        assert.equal((await receipt(pending.id)).history.at(-1).stage, 'index');
        await publish(pool, v, policy);
        assert.equal((await receipt(pending.id)).status, 'verified');
        assert.equal(head(v), commit);
        assert.equal(git(f.repo, 'rev-list', '--count', before + '..main'), '1');
        assert.equal(tree(f.repo, commit).has('index.md'), false);
        assert.equal(tree(f.repo, commit).has('log.md'), false);
        assert.ok(!git(f.repo, 'show', 'main:inbox/resume.md').includes('source:'));
        f.git('fetch', '-q', 'origin', 'main');
        f.git('merge', '--ff-only', 'FETCH_HEAD');
        f.put('wiki/Later.md', '---\ntitle: Later\n---\nIntervening work.\n');
        const legacyIndex = '---\ntitle: Curated index\n---\nManual navigation.\n';
        const legacyLog = '---\ntitle: Legacy log\n---\nOriginal log.\n';
        f.put('index.md', legacyIndex);
        f.put('log.md', legacyLog);
        const tricky = 'wiki/Research (A) #1.md';
        f.put(tricky, '---\ntitle: "]([bad](target)) <img> & A"\n---\nMore work.\n');
        const reportPath = 'wiki/Review.md';
        const reportQuery = 'ZXQ98670-wombat';
        const reportHeader = '---\ntitle: Maintenance review\ntype: generated-housekeeping\n---\n';
        const originalReport = reportHeader + reportQuery + '\n\n[[index]]\n';
        const currentReport = originalReport + '\nNavigation audit.\n';
        const navigation: Record<string, string> = {
          'wiki/Body.md': '---\ntitle: Body example\n---\nNavigation audit. type: generated-housekeeping\n',
          'wiki/Similar.md': '---\ntype: generated-housekeeping-draft\n---\nNavigation audit.\n',
          'wiki/Case.md': '---\ntype: Generated-Housekeeping\n---\nNavigation audit.\n',
          'wiki/Space.md': '---\ntype: "generated-housekeeping "\n---\nNavigation audit.\n',
          'wiki/List.md': '---\ntype: [generated-housekeeping]\n---\nNavigation audit.\n',
          'wiki/Guide.md': '---\ntype: guide\n---\nNavigation audit. [[wiki/Review]]\n',
        };
        const scopedReports = {
          'sources/Audit.md': reportHeader + 'Source audit marker.\n',
          'inbox/Audit.md': reportHeader + 'Inbox audit marker.\n',
        };
        f.put(reportPath, originalReport);
        for (const [path, raw] of Object.entries({ ...navigation, ...scopedReports })) f.put(path, raw);
        f.git(
          'add', 'wiki/Later.md', 'index.md', 'log.md', tricky, reportPath,
          ...Object.keys(navigation), ...Object.keys(scopedReports)
        );
        f.git('commit', '-qm', 'docs: later work');
        f.git('revert', '--no-edit', commit);
        assert.ok(tree(f.work, 'HEAD').has('wiki/Later.md'));
        assert.ok(!tree(f.work, 'HEAD').has('inbox/resume.md'));
        f.git('push', '-q', 'origin', 'main');
        await publish(pool, v, policy);
        assert.ok((await notes(pool)).some((n) => n.path === 'wiki/Later.md'));
        const previousReport = (await notes(pool)).find((n) => n.path === reportPath);
        assert.ok(previousReport);
        assert.equal(previousReport.document.noteType, 'generated-housekeeping');
        f.put(reportPath, currentReport);
        f.git('add', reportPath);
        f.git('commit', '-qm', 'docs: update synthetic maintenance review');
        f.git('push', '-q', 'origin', 'main');
        await refresh(pool, v);
        const laterNotes = await notes(pool);
        const atPath = (path: string) => {
          const found = laterNotes.find((n) => n.path === path);
          assert.ok(found, path);
          return found;
        };
        const report = atPath(reportPath);
        const authoredIndex = atPath('index.md');
        const guide = atPath('wiki/Guide.md');
        assert.equal(report.id, previousReport.id);
        assert.notEqual(report.revision, previousReport.revision);
        assert.equal(report.document.raw, currentReport);
        assert.equal(report.document.noteType, 'generated-housekeeping');
        const filteredRecent = await recentBoth();
        assert.deepEqual(filteredRecent.items, expectedRecent(laterNotes));
        assert.ok(!filteredRecent.items.some((item) => item.id === report.id));
        for (const path of ['index.md', 'log.md', ...Object.keys(navigation), ...Object.keys(scopedReports)]) {
          assert.ok(filteredRecent.items.some((item) => item.path === path), path);
        }
        const searchBoth = async (input: Record<string, string | number>) => {
          const params = new URLSearchParams();
          for (const [name, value] of Object.entries(input)) params.set(name, String(value));
          const response = await http('notes?' + params);
          assert.equal(response.status, 200);
          const result = knowledgeTools.search_notes.output.parse(await call('search_notes', input));
          assert.deepEqual(await response.json(), result);
          assert.equal(result.status, 'complete');
          assert.deepEqual(result.branches, { semantic: 'ok', regex: 'ok' });
          assert.equal(result.stale, false);
          return result;
        };
        const markedOnly = { query: reportQuery };
        for (const input of [markedOnly, { ...markedOnly, scope: 'compiled' }]) {
          const result = await searchBoth(input);
          assert.deepEqual(result.items, []);
          assert.equal(result.nextCursor, null);
        }
        const optedIn = await searchBoth({ ...markedOnly, scope: 'all' });
        const reportHit = optedIn.items.find((item) => item.id === report.id && item.text === reportQuery);
        assert.ok(reportHit);
        assert.deepEqual(reportHit.matchedBy, ['semantic', 'regex']);
        assert.equal(reportHit.revision, report.revision);
        assert.equal(currentReport.slice(reportHit.start, reportHit.end), reportQuery);
        assert.ok(reportHit.citations.some((c) => c.id === authoredIndex.id && c.revision === authoredIndex.revision));
        assert.equal((await call('search_notes', { ...markedOnly, scope: 'all' }, hiddenToken)).code, 'forbidden');
        assert.equal((await call('get_note', { id: report.id }, hiddenToken)).code, 'forbidden');
        for (const [scopeName, markerText] of [
          ['sources', 'Source audit marker.'],
          ['inbox', 'Inbox audit marker.'],
        ] as const) {
          const scoped = await searchBoth({ query: markerText, scope: scopeName });
          assert.ok(scoped.items.some((item) => item.path === scopeName + '/Audit.md' && item.matchedBy.includes('regex')));
          assert.ok(scoped.items.every((item) => item.path.startsWith(scopeName + '/')));
        }
        const navigationQuery = {
          query: 'Navigation audit.',
          pattern: 'Navigation audit|Manual navigation|Original log|Source audit marker|Inbox audit marker',
        };
        const ordinary = await searchBoth(navigationQuery);
        const explicit = await searchBoth({ ...navigationQuery, scope: 'compiled' });
        assert.deepEqual(ordinary, explicit);
        for (const path of ['index.md', 'log.md', ...Object.keys(navigation)]) {
          const expected = atPath(path);
          assert.ok(ordinary.items.some((item) => item.id === expected.id && item.matchedBy.includes('regex')), path);
        }
        assert.ok(ordinary.items.every((item) => item.id !== report.id && atPath(item.path).document.scope === 'compiled'));
        const guideHit = ordinary.items.find((item) => item.id === guide.id);
        assert.ok(guideHit?.citations.some((c) => c.id === report.id && c.revision === report.revision));
        const inclusive = await searchBoth({ ...navigationQuery, scope: 'all' });
        assert.ok(inclusive.items.some((item) => item.id === report.id && item.matchedBy.includes('regex')));
        for (const path of Object.keys(scopedReports)) assert.ok(inclusive.items.some((item) => item.path === path));

        // Reconstruct the former binding independently from the current generation and read grant.
        const accessKey = key(current());
        const readGrant = required(await grants(pool, accessKey));
        const generation = (await pool.query(
          'SELECT generation FROM kb_collections WHERE owner=$1 AND collection=$2', scope
        )).rows[0].generation;
        const oldCursor = (scopeName: 'compiled' | 'all') => {
          const input = searchInput.parse({ ...navigationQuery, scope: scopeName, limit: 1 });
          const binding = [
            accessKey, readGrant, generation, 'search_notes', { ...input, cursor: undefined },
            { semantic: 'ok', regex: 'ok' }, 'rrf60-v1',
          ];
          const token = page([0, 1], input, client.token, binding).nextCursor;
          assert.ok(token);
          return token;
        };
        const compiledPage = await searchBoth({ ...navigationQuery, limit: 1 });
        const allPage = await searchBoth({ ...navigationQuery, scope: 'all', limit: 1 });
        assert.ok(compiledPage.nextCursor);
        assert.ok(allPage.nextCursor);
        assert.equal(allPage.nextCursor, oldCursor('all'));
        const previousCursor = oldCursor('compiled');
        assert.notEqual(compiledPage.nextCursor, previousCursor);
        const nearbyNavigation = { ...navigationQuery, context: 'nearby' };
        const nearby = await searchBoth(nearbyNavigation);
        assert.ok(ordinary.items.every((item) => !('context' in item)));
        assert.deepEqual(byPassage(nearby.items.map(({ context, ...item }) => {
          assert.ok(context && context.length <= 4);
          assert.notEqual(item.id, report.id);
          assert.equal(atPath(item.path).document.scope, 'compiled');
          return item;
        })), byPassage(ordinary.items));
        assert.deepEqual((await searchBoth({ ...markedOnly, context: 'nearby' })).items, []);
        const expanded = await searchBoth({ ...markedOnly, scope: 'all', context: 'nearby' });
        const currentHit = expanded.items.find((item) => item.id === report.id && item.start === reportHit.start);
        assert.ok(currentHit?.context);
        const { context: surrounding, ...originalHit } = currentHit;
        assert.deepEqual(originalHit, reportHit);
        assert.ok(surrounding.some((p) => p.text.includes('Navigation audit.')));
        for (const p of surrounding) assert.equal(currentReport.slice(p.start, p.end), p.text);
        const nearbyPage = await searchBoth({ ...nearbyNavigation, limit: 1 });
        assert.ok(nearbyPage.nextCursor);
        assert.deepEqual(await searchBoth({ ...nearbyNavigation, limit: 1 }), nearbyPage);
        const nearbyPages = [...nearbyPage.items];
        let nearbyCursor: string | null = nearbyPage.nextCursor;
        while (nearbyCursor) {
          assert.ok(nearbyPages.length < nearby.items.length);
          const part = await searchBoth({ ...nearbyNavigation, limit: 1, cursor: nearbyCursor });
          nearbyPages.push(...part.items);
          nearbyCursor = part.nextCursor;
        }
        assert.deepEqual(nearbyPages, nearby.items);
        assert.equal(new Set(nearbyPages.map((h) => h.id + ':' + h.start)).size, nearbyPages.length);
        const invalidRecall: Record<string, string | number>[] = [];
        for (const [input, legacy] of [[navigationQuery, compiledPage], [nearbyNavigation, nearbyPage]] as const) {
          const wide = { ...input, recall: 'expanded' };
          const result = await searchBoth({ ...wide, limit: 100 });
          assert.ok(result.items.every((h) => h.id !== report.id && h.id !== hiddenId));
          assert.ok(result.items.every((h) => ('context' in h) === ('context' in input)));
          const prior = await searchBoth({ ...input, limit: 100 });
          // Expansion may rerank the union. All original spans must still be reachable exactly once.
          for (const hit of prior.items) {
            const same = result.items.filter((h) => h.id === hit.id && h.start === hit.start);
            assert.equal(same.length, 1);
            assert.equal(same[0].text, hit.text);
            assert.equal(same[0].end, hit.end);
          }
          const start = await searchBoth({ ...wide, limit: 1 });
          assert.ok(start.nextCursor && legacy.nextCursor);
          assert.deepEqual(start, await searchBoth({ ...wide, limit: 1 }));
          const collected = [...start.items];
          let cursor: string | null = start.nextCursor;
          while (cursor) {
            assert.ok(collected.length < result.items.length);
            const part = await searchBoth({ ...wide, limit: 1, cursor });
            collected.push(...part.items);
            cursor = part.nextCursor;
          }
          assert.deepEqual(collected, result.items);
          assert.deepEqual(await searchBoth({ ...input, limit: 1 }), legacy);
          invalidRecall.push({ ...wide, limit: 1, cursor: legacy.nextCursor },
            { ...input, limit: 1, cursor: start.nextCursor });
          assert.deepEqual(await call('search_notes', wide, hiddenToken), { code: 'forbidden' });
          assert.equal((await http('notes?' + new URLSearchParams(wide), undefined, reviewer.token)).status, 403);
        }
        assert.equal('recall' in searchInput.parse(navigationQuery), false);
        for (const view of ['content', 'history', 'markdown', 'links', 'impact']) {
          const input = { id: guide.id, view, recall: 'expanded', ...(view === 'impact' ? markedOnly : {}) };
          assert.deepEqual(await call('get_note', input), { code: 'invalid_input' });
        }
        for (const input of [
          ...invalidRecall,
          { ...navigationQuery, recall: 'unknown' },
          { ...navigationQuery, recall: '' },
          { ...navigationQuery, context: 'unknown' },
          { ...navigationQuery, context: '' },
          { ...navigationQuery, limit: 1, cursor: nearbyPage.nextCursor },
          { ...nearbyNavigation, limit: 1, cursor: compiledPage.nextCursor },
          { ...navigationQuery, limit: 1, cursor: previousCursor },
          { ...navigationQuery, scope: 'compiled', limit: 1, cursor: previousCursor },
          { ...navigationQuery, scope: 'compiled', limit: 1, cursor: allPage.nextCursor },
          { ...navigationQuery, scope: 'all', limit: 1, cursor: compiledPage.nextCursor },
        ]) {
          assert.deepEqual(await call('search_notes', input), { code: 'invalid_input' });
          const params = new URLSearchParams();
          for (const [name, value] of Object.entries(input)) params.set(name, String(value));
          assert.equal((await http('notes?' + params)).status, 400);
        }
        const restarted = await searchBoth({ ...navigationQuery, scope: 'compiled', limit: 1 });
        assert.deepEqual(restarted, compiledPage);
        const collected = [...restarted.items];
        let next = restarted.nextCursor;
        while (next) {
          assert.ok(collected.length < ordinary.items.length);
          const subsequent = await searchBoth({ ...navigationQuery, scope: 'compiled', limit: 1, cursor: next });
          collected.push(...subsequent.items);
          next = subsequent.nextCursor;
        }
        assert.deepEqual(collected, ordinary.items);
        assert.equal(new Set(collected.map((item) => item.id + ':' + item.start)).size, collected.length);
        const allSecond = await searchBoth({ ...navigationQuery, scope: 'all', limit: 1, cursor: oldCursor('all') });
        assert.deepEqual(allSecond.items, inclusive.items.slice(1, 2));

        // Give 100 marked passages strictly higher scores than the authored passage in both rankings.
        // Filtering after either top-100 limit would lose the only eligible result.
        const rankedReport: Note = {
          ...report,
          document: {
            ...report.document,
            title: 'Report',
            passages: Array.from({ length: 100 }, (_, i) => ({
              heading: 'Audit', start: i * 10, end: i * 10 + 5, text: 'Audit', fingerprint: 'marked',
            })),
          },
        };
        const rankedGuide: Note = {
          ...guide,
          document: {
            ...guide.document,
            title: 'Guide',
            passages: [{ heading: 'Guide', start: 0, end: 13, text: 'Manual audit.', fingerprint: 'authored' }],
          },
        };
        const rankedNotes = [rankedReport, rankedGuide];
        const fixedModel = { ...encoder, dimensions: 2, async encode() { return [1, 0]; } };
        const fixedVectors = new Map<string, number[]>([['marked', [1, 0]], ['authored', [0.6, 0.8]]]);
        const rankingArgs = searchInput.parse({ query: 'Audit' });
        const ranked = await hybrid(rankedNotes, rankingArgs, fixedModel, fixedVectors);
        assert.equal(ranked.status, 'complete');
        assert.deepEqual(ranked.items.map((item) => item.id), [guide.id]);
        assert.deepEqual(ranked.items[0].matchedBy, ['semantic', 'regex']);
        const unfiltered = await hybrid(rankedNotes, { ...rankingArgs, scope: 'all' }, fixedModel, fixedVectors);
        assert.equal(unfiltered.status, 'complete');
        assert.equal(unfiltered.items.length, 100);
        assert.ok(unfiltered.items.every((item) => item.id === report.id && item.matchedBy.length === 2));
        for (const branch of ['regex', 'semantic'] as const) {
          const surviving = (scopeName: 'compiled' | 'all') => hybrid(
            rankedNotes, { ...rankingArgs, scope: scopeName }, fixedModel,
            branch === 'regex' ? null : fixedVectors, undefined,
            branch === 'semantic' ? { bytes: 1, ms: 500 } : undefined
          );
          const filtered = await surviving('compiled');
          const control = await surviving('all');
          const health = branch === 'regex'
            ? { semantic: 'model_or_index_unavailable', regex: 'ok' }
            : { semantic: 'ok', regex: 'scan_unavailable' };
          for (const result of [filtered, control]) {
            assert.equal(result.status, 'degraded');
            assert.deepEqual(result.branches, health);
            for (const item of result.items) assert.deepEqual(item.matchedBy, [branch]);
          }
          assert.deepEqual(filtered.items.map((item) => item.id), [guide.id]);
          assert.equal(control.items.length, 100);
          assert.ok(control.items.every((item) => item.id === report.id));
        }
        const nearArgs = searchInput.parse({ query: 'Audit', context: 'nearby' });
        const nearRanked = await hybrid(rankedNotes, nearArgs, fixedModel, fixedVectors);
        assert.deepEqual(nearRanked.items, [{ ...ranked.items[0], context: [] }]);
        const tinyScan = { bytes: 1, ms: 500 };
        const semanticOnly = await hybrid(rankedNotes, nearArgs, fixedModel, fixedVectors, undefined, tinyScan);
        const regexOnly = await hybrid(rankedNotes, nearArgs, fixedModel, null);
        for (const [result, method] of [[semanticOnly, 'semantic'], [regexOnly, 'regex']] as const) {
          assert.equal(result.status, 'degraded');
          assert.deepEqual(result.items.map((h) => [h.id, h.matchedBy, h.context]), [[guide.id, [method], []]]);
          assert.equal(result.branches[method], 'ok');
        }
        await assert.rejects(hybrid(rankedNotes, nearArgs, fixedModel, null, undefined, tinyScan), {
          code: 'unavailable',
        });

        // The middle qualification is evidence, not another literal hit.
        const paragraphs = [
          'PILOT-42 🚢 opens.', 'Harbor schedule.', 'PILOT-42 delivery takes six days.',
          'Island orders require two more days.', 'Check the forecast.', 'PILOT-42 closes.',
        ];
        const raw = paragraphs.join('\r\n\r\n');
        const schedule = { ...guide, document: markdown('wiki/Schedule.md', raw) };
        const competitor = {
          ...report,
          document: markdown('wiki/Delivery.md', 'A separate PILOT-42 schedule.'),
        };
        const options = searchInput.parse({ query: 'DELIVERY', pattern: 'PILOT-42', context: 'nearby' });
        const candidates = [schedule, competitor];
        const evidence = await hybrid(candidates, options, fixedModel, null);
        assert.equal(evidence.items.length, 4);
        assert.equal(evidence.items[0].id, competitor.id);
        assert.deepEqual(evidence.items[0].context, []);
        assert.deepEqual(evidence, await hybrid([...candidates].reverse(), options, fixedModel, null));
        const scheduleHits = evidence.items.filter((h) => h.id === guide.id);
        assert.equal(scheduleHits[0].text, paragraphs[2]);
        for (const [index, positions] of [[0, [1, 2]], [2, [0, 1, 3, 4]], [5, [3, 4]]] as const) {
          const hit = scheduleHits.find((h) => h.text === paragraphs[index]);
          assert.ok(hit?.context);
          assert.deepEqual(hit.matchedBy, ['regex']);
          assert.equal(hit.regexField, 'body');
          assert.equal(raw.slice(hit.start, hit.end), hit.text);
          assert.deepEqual(hit.context, positions.map((i) => {
            const { text, heading, start, end } = schedule.document.passages[i];
            return { text, heading, start, end };
          }));
          for (const p of hit.context) {
            assert.ok(p.text.length <= 1200);
            assert.equal(raw.slice(p.start, p.end), p.text);
          }
        }
        const neutral = { ...competitor, document: markdown('wiki/Alternative.md', 'A separate PILOT-42 schedule.') };
        const diverse = await hybrid([schedule, neutral], options, fixedModel, null);
        assert.deepEqual(diverse.items.slice(0, 2).map((h) => h.id), [guide.id, report.id]);

        // Equal regex starts and flat one-term coverage previously favored the first generic hit.
        const evidenceNote = (id: string, ...lines: string[]): Note => {
          const path = 'wiki/' + id + '.md';
          return { ...guide, id, path, document: markdown(path, lines.join('\n\n')) };
        };
        {
          const vectors = new Map<string, number[]>();
          const make = (id: string, text: string, score = 0.3, heading = '') => {
            const n = evidenceNote(id, text);
            const p = n.document.passages[0];
            p.heading = heading;
            p.fingerprint = id;
            vectors.set(id, [score, Math.sqrt(1 - score * score)]);
            return n;
          };
          const base = searchInput.parse({ query: 'what is the cobalt cobalt shipment ETA ax', pattern: 'ZX-[0-9]+' });
          const wide = { ...base, recall: 'expanded' } as const;
          const body = 'Shipment of ＣＯＢＡＬＴ';
          const title = make('cobalt', 'Shipment ZX-42', 0.25);
          const head = make('head', 'Shipment pending', 0.3999, 'Cobalt');
          const marked = make('marked', body);
          marked.document.noteType = 'generated-housekeeping';
          const source = make('source', body);
          source.document.scope = 'sources';
          const sample = [title, head, marked, source, make('low', body, 0.2499),
            make('repeat', 'what the cobalt cobalt ax'), make('shipment', 'Unrelated', 0.3, 'Cobalt'),
            make('exact', 'ZX-77'), make('strong', 'Unrelated', 0.4), make('rich', body + ' ETA', 0.25)];
          const run = (input: typeof base, list = sample) => hybrid(list, input, fixedModel, vectors);
          const plain = await run(base);
          assert.deepEqual(plain.items.map((h) => h.id).sort(), ['cobalt', 'exact', 'strong']);
          const result = await run(wide);
          assert.equal(result.status, 'complete');
          assert.deepEqual(result, await run(wide, [...sample].reverse()));
          assert.deepEqual(result.items.map((h) => [h.id, h.matchedBy.join(), h.regexField]), [
            ['cobalt', 'semantic,regex', 'body'], ['exact', 'regex', 'body'], ['strong', 'semantic', undefined],
            ['rich', 'semantic', undefined], ['head', 'semantic', undefined],
          ]);
          const hit = result.items[0];
          assert.equal(title.document.raw.slice(hit.start, hit.end), hit.text);
          assert.equal(hit.revision, title.revision);
          assert.deepEqual(hit.citations, title.document.links.filter((l) => l.id));
          assert.deepEqual((await run({ ...wide, scope: 'sources' })).items.map((h) => h.id), ['source']);
          assert.equal((await run({ ...wide, scope: 'all' })).items.length, 7);
          const split = evidenceNote('apart', 'cobalt', 'shipment');
          for (const p of split.document.passages) vectors.set(p.fingerprint, [0.3, 0]);
          assert.deepEqual((await run({ ...wide, context: 'nearby' }, [split])).items, []);
          const literal = await run({ ...wide, query: 'ZX-42', pattern: undefined }, sample);
          assert.deepEqual(literal.items.find((h) => h.id === 'cobalt')?.matchedBy, ['regex']);
          // Generic question wording cannot supply a second subject term.
          const vague = make('vague', 'Information regarding cobalt includes other details.');
          const unanswered = { ...wide, query: 'What other information regarding cobalt shipment details?', pattern: undefined };
          assert.deepEqual((await run(unanswered, [vague])).items, []);
          assert.deepEqual((await run({ ...unanswered, context: 'nearby' }, [vague])).items, []);
          assert.deepEqual((await run(unanswered, [head])).items.map((h) => h.id), ['head']);
          // Search instructions and generic metadata are not independent subject evidence.
          const generic = [
            make('inventory', 'The notes say cobalt was recorded in the document.'),
            make('Evidence', 'Cobalt inventory.'),
            make('archive', 'Cobalt inventory.', 0.39, 'Source references'),
            make('manifest', 'See the notes for evidence.', 0.35, 'Cobalt shipment'),
          ];
          const question = 'What do the notes say about cobalt shipment? See recorded evidence and source references.';
          for (const context of [undefined, 'nearby'] as const) {
            const input = { ...unanswered, query: question, context };
            assert.deepEqual((await run(input, generic)).items, []);
            const supported = await run(input, [...generic, head]);
            assert.deepEqual(supported.items.map((h) => [h.id, h.matchedBy]), [['head', ['semantic']]]);
            const exact = await run({ ...input, pattern: 'Cobalt inventory' }, generic);
            assert.equal(exact.items.length, 2);
            for (const h of exact.items) {
              assert.deepEqual(h.matchedBy, ['regex']);
              assert.equal(h.regexField, 'body');
            }
          }

          // Two generic matches cannot substitute for a missing subject or a different identifier.
          const wrong = make('wrong', 'Nickel shipment ETA pending.');
          const other = make('other', 'Cobalt shipment manifest ZX-441.');
          for (const context of [undefined, 'nearby'] as const) {
            for (const query of ['cobalt shipment ETA', 'ETA shipment cobalt cobalt']) {
              const input = { ...wide, pattern: undefined, query, context };
              assert.deepEqual((await run(input, [wrong])).items, []);
              assert.deepEqual((await run(input, [head, wrong])).items.map((h) => h.id), ['head']);
              const exact = await run({ ...input, pattern: 'Nickel' }, [wrong]);
              assert.deepEqual(exact.items[0].matchedBy, ['regex']);
            }
            const manifest = { ...wide, context, pattern: undefined, query: 'cobalt shipment manifest ZX-442' };
            assert.deepEqual((await run(manifest, [other])).items, []);
            assert.equal((await run({ ...manifest, query: 'cobalt shipment manifest ZX-441' }, [other])).items.length, 1);
          }

          // The coverage boundary includes 12 of 16 characters but excludes 12 of 17.
          const boundary = make('boundary', 'Rocket on cobalt fuel.');
          assert.equal((await run({ ...wide, query: 'blue cobalt rocket' }, [boundary])).items.length, 1);
          assert.deepEqual((await run({ ...wide, query: 'green cobalt rocket' }, [boundary])).items, []);

          // Same semantic order and regex matches must produce the same fused nearby ranking,
          // whether the semantic tail came from ordinary hits or from expansion.
          const established = make('established', 'Confirmed dispatch.', 0.6);
          const dense = make('cobalt shipment ETA', 'Cobalt shipment ETA', 0.39, 'Cobalt shipment ETA');
          const competition = [established, dense, title, make('code', 'ZX-10'), head];
          const nearby = { ...base, context: 'nearby' } as const;
          const retry = { ...nearby, recall: 'expanded' } as const;
          const recovered = await run(retry, competition);
          const reference = new Map(vectors);
          // Corroboration orders dense (3 terms) before head and title (2 each).
          reference.set(dense.id, [0.55, 0]);
          reference.set(head.id, [0.5, 0]);
          reference.set(title.id, [0.45, 0]);
          assert.deepEqual(recovered, await hybrid(competition, nearby, fixedModel, reference));
          assert.deepEqual(recovered.items[0].matchedBy, ['semantic', 'regex']);
          assert.equal(recovered.items[0].id, title.id);
          assert.equal(recovered.items.length, 5);
          assert.deepEqual(recovered, await run(retry, [...competition].reverse()));
          const shared = evidenceNote('shared', 'Confirmed dispatch.', 'Cobalt shipment ETA');
          const [firstPassage, secondPassage] = shared.document.passages;
          vectors.set(firstPassage.fingerprint, [0.6, 0.8]);
          vectors.set(secondPassage.fingerprint, [0.35, 0]);
          const sharedList = [shared, established];
          const supplemented = await run(retry, sharedList);
          const sameOrder = new Map(vectors);
          sameOrder.set(secondPassage.fingerprint, [0.45, 0]);
          assert.deepEqual(supplemented, await hybrid(sharedList, nearby, fixedModel, sameOrder));
          assert.deepEqual(supplemented.items.filter((h) => h.id === shared.id).map((h) => h.start),
            [secondPassage.start, firstPassage.start]);
          const many = Array.from({ length: 125 }, (_, i) => make('n' + (100 + i), body, i < 101 ? 0.5 : 0.3));
          const original = await run(base, many);
          const full = await run(wide, many);
          assert.equal(original.items.length, 100);
          assert.equal(full.items.length, 120);
          assert.deepEqual(full.items.slice(0, 100), original.items);
          assert.deepEqual(full.items.slice(100).map((h) => h.id), many.slice(101, 121).map((n) => n.id));
          assert.deepEqual(full, await run(wide, [...many].reverse()));
          const regex = await hybrid(sample, wide, fixedModel, null);
          const semantic = await hybrid(sample, wide, fixedModel, vectors, undefined, tinyScan);
          assert.deepEqual(regex.branches, { semantic: 'model_or_index_unavailable', regex: 'ok' });
          assert.deepEqual(semantic.branches, { semantic: 'ok', regex: 'scan_unavailable' });
          assert.deepEqual(regex.items.map((h) => h.id).sort(), ['cobalt', 'exact']);
          assert.deepEqual(semantic.items.map((h) => h.id), ['strong', 'rich', 'head', 'cobalt']);
          for (const [r, label] of [[regex, 'regex'], [semantic, 'semantic']] as const) {
            assert.equal(r.status, 'degraded');
            for (const h of r.items) assert.deepEqual(h.matchedBy, [label]);
          }
          await assert.rejects(hybrid(sample, wide, fixedModel, null, undefined, tinyScan), { code: 'unavailable' });
        }
        const weightedArgs = searchInput.parse({
          query: 'delivery cobalt', pattern: 'MARK', context: 'nearby',
        });
        const common = evidenceNote('a', 'MARK delivery', 'MARK delivery again');
        const specific = evidenceNote('b', 'MARK cobalt', 'MARK cobalt again', 'MARK cobalt detail');
        const alternatives = ['c', 'd', 'e'].map((id) => evidenceNote(id, 'MARK delivery'));
        const poolNotes = [common, specific, ...alternatives];
        const weighted = await hybrid(poolNotes, weightedArgs, fixedModel, null);
        assert.deepEqual(weighted.items.slice(0, 2).map((h) => h.id), ['b', 'a']);
        assert.equal(weighted.items[0].text, 'MARK cobalt');
        assert.deepEqual(weighted, await hybrid([...poolNotes].reverse(), weightedArgs, fixedModel, null));
        const baseline = await hybrid(poolNotes, { ...weightedArgs, context: undefined }, fixedModel, null);
        assert.equal(baseline.items[0].id, 'a');
        assert.equal(baseline.items.length, 8);
        const collectedEvidence: typeof weighted.items = [];
        let evidenceCursor: string | undefined;
        do {
          const part = page(weighted.items, { limit: 2, cursor: evidenceCursor }, client.token, weightedArgs);
          collectedEvidence.push(...part.items);
          evidenceCursor = part.nextCursor ?? undefined;
        } while (evidenceCursor);
        assert.deepEqual(collectedEvidence, weighted.items);
        assert.deepEqual(byPassage(collectedEvidence.map(({ context, ...hit }) => {
          assert.ok(context);
          assert.deepEqual(hit.matchedBy, ['regex']);
          assert.equal(hit.regexField, 'body');
          return hit;
        })), byPassage(baseline.items));

        // A later, more distinctive passage leads when its note covers both terms across hits.
        const partial = evidenceNote('a', 'MARK cobalt');
        const combined = evidenceNote('b', 'MARK delivery', 'MARK cobalt');
        const splitNotes = [partial, combined, ...alternatives];
        const split = await hybrid(splitNotes, weightedArgs, fixedModel, null);
        assert.deepEqual(split.items.slice(0, 2).map((h) => [h.id, h.text]), [
          ['b', 'MARK cobalt'], ['a', 'MARK cobalt'],
        ]);
        assert.deepEqual(split, await hybrid([...splitNotes].reverse(), weightedArgs, fixedModel, null));
        const excluded = evidenceNote('excluded', 'MARK delivery cobalt');
        excluded.document.noteType = 'generated-housekeeping';
        assert.deepEqual(await hybrid([...splitNotes, excluded], weightedArgs, fixedModel, null), split);
        const contextOnly = evidenceNote('b', 'MARK cobalt', 'delivery');
        const withoutSupport = await hybrid([partial, contextOnly, ...alternatives], weightedArgs, fixedModel, null);
        assert.equal(withoutSupport.items[0].id, 'a');
        assert.equal(withoutSupport.items.length, 5);
        assert.ok(withoutSupport.items.find((h) => h.id === 'b')?.context?.some((p) => p.text === 'delivery'));

        // Token-equivalent wording must not displace a literal code match.
        const codeArgs = searchInput.parse({ query: 'ZX-42', pattern: 'MARK', context: 'nearby' });
        const codes = await hybrid([
          evidenceNote('a', 'MARK ZX 42'), evidenceNote('b', 'MARK ZX-42'),
        ], codeArgs, fixedModel, null);
        assert.equal(codes.items[0].text, 'MARK ZX-42');
        const legacyDocument = { ...rankedReport.document };
        delete legacyDocument.noteType;
        const legacyResult = await hybrid([{ ...rankedReport, document: legacyDocument }], rankingArgs, fixedModel, fixedVectors);
        assert.equal(legacyResult.items.length, 100);

        const reportImpact = await call('get_note', { id: authoredIndex.id, view: 'impact', ...markedOnly });
        assert.equal(reportImpact.status, 'complete');
        assert.ok(reportImpact.items.some((item: Hit) => item.id === report.id && item.text === reportQuery));
        assert.ok(reportImpact.backlinks.some((item: Note) => item.id === report.id));
        const reportLinks = await call('get_note', { id: report.id, view: 'links' });
        assert.ok(reportLinks.links.some((item: Note) => item.id === authoredIndex.id));
        assert.ok(reportLinks.backlinks.some((item: Note) => item.id === guide.id));
        assert.equal((await call('get_note', { id: report.id })).markdown, currentReport);
        const reportHistory = await call('get_note', { id: report.id, view: 'history' });
        assert.deepEqual(reportHistory.items.map((item: Note) => item.revision), [report.revision, previousReport.revision]);
        for (const [revision, raw] of [[report.revision, currentReport], [previousReport.revision, originalReport]] as const) {
          const exactReport = await call('get_note', { id: report.id, revision, view: 'markdown' });
          assert.equal(exactReport.markdown, raw);
          assert.equal(exactReport.revision, revision);
          assert.deepEqual(await (await http('notes/' + report.id + '?view=markdown&revision=' + revision)).json(), exactReport);
        }
        const reportExport = join(f.root, 'report-export');
        exportVault(v, head(v), reportExport);
        for (const [path, raw] of Object.entries({
          [reportPath]: currentReport, 'index.md': legacyIndex, 'log.md': legacyLog, ...navigation, ...scopedReports,
        })) assert.deepEqual(readFileSync(join(reportExport, path)), Buffer.from(raw));
        console.log('Compiled housekeeping exclusion, scoped recovery, ranking limits and cursor compatibility passed');
        for (const mode of ['100755', '120000']) {
          const blob = f.git('hash-object', '-w', 'scratch.txt');
          f.git('update-index', '--add', '--cacheinfo', mode, blob, 'wiki/unsafe.md');
          assert.throws(() => tree(f.work, f.git('write-tree')));
          f.git('update-index', '--force-remove', 'wiki/unsafe.md');
        }
        await pool.query("UPDATE kb_grants SET expires_at=now() WHERE capability='read'");
        assert.equal((await call()).length, 6);
        assert.equal((await call('search_notes', query)).code, 'forbidden');
        await pool.query("UPDATE kb_grants SET expires_at=now()+interval '1 hour' WHERE capability='read'");
        const longText = 'A long passage 🚀. '.repeat(300);
        const long = await send({
          requestId: 'long',
          expectedVersion: 0,
          reason: 'Pagination',
          edits: [
            { op: 'capture', captureId: 'long', expectedVersion: 0, title: 'Long note', text: longText },
          ],
        });
        await publish(pool, v, policy);
        const longId = (await receipt(long.id)).history.at(-1).ids[0];
        const longNote = (await notes(pool)).find((n) => n.id === longId);
        assert.ok(longNote);
        const part = await call('get_note', { id: longId, view: 'markdown' });
        assert.equal(typeof part.markdown, 'string');
        assert.ok(part.markdown.includes('🚀'));
        assert.equal(Array.from(part.markdown).length, 4096);
        assert.ok(part.markdown.length > 4096);
        assert.doesNotMatch(part.markdown, /\p{Surrogate}/u);
        assert.ok(typeof part.nextCursor === 'string' && part.nextCursor.length > 0);
        const rest = await call('get_note', { id: longId, view: 'markdown', cursor: part.nextCursor });
        assert.equal(typeof rest.markdown, 'string');
        assert.doesNotMatch(rest.markdown, /\p{Surrogate}/u);
        assert.equal(rest.nextCursor, null);
        const reconstructed = part.markdown + rest.markdown;
        assert.equal(reconstructed, longNote.document.raw);
        assert.equal(reconstructed.slice(longNote.document.bodyStart), longText);
        // One assistant connection can use a stable project ID across both features.
        const [project] = (await call('get_today', { workspace: 'projects', unassigned: true })).items;
        assert.equal(project.id, 'studio');
        const area = await (
          await http(
            'actions/create_area',
            {
              requestId: 'area',
              expectedVersion: 0,
              label: 'Business',
            },
            reviewer.token
          )
        ).json();
        assert.ok(area.areaId);
        const link = {
          requestId: 'studio-link',
          expectedVersion: 0,
          reason: 'Group related work',
          change: { action: 'link_area', areaId: area.areaId, initiativeId: project.id },
        };
        assert.equal((await call('propose_change', link)).code, 'forbidden');
        proposal = { id: 'workspace-suggestions', expiresAt };
        const catalog = await call();
        const discovery = (await request()).tools as { name: string; description: string }[];
        for (const name of ['save_notes', 'search_notes'])
          assert.ok(discovery.find((t) => t.name === name)?.description.includes('[project:ID]'));
        const searchDescription = discovery.find((t) => t.name === 'search_notes')?.description;
        assert.ok(searchDescription);
        assert.match(searchDescription, /compiled.*generated-housekeeping/);
        assert.match(searchDescription, /scope: "all"/);
        assert.match(searchDescription, /without a cursor/);
        for (const name of ['get_today', 'propose_change', 'save_notes', 'search_notes'])
          assert.ok(catalog.includes(name));
        for (const name of ['link_area', 'approve_change']) assert.ok(!catalog.includes(name));
        const pendingLink = await call('propose_change', link);
        assert.equal(pendingLink.status, 'pending');
        const projects = () => call('get_today', { workspace: 'projects', areaId: area.areaId });
        assert.deepEqual((await projects()).items, []);
        const marker = '[project:' + project.id + ']';
        const projectNote = {
          requestId: 'studio-note',
          expectedVersion: 0,
          reason: 'Remember interview preparation',
          edits: [
            {
              op: 'capture',
              captureId: 'buyer-prep',
              expectedVersion: 0,
              title: 'Buyer prep',
              text: marker + ' Ask the buyer about seasonal demand.',
            },
          ],
        };
        assert.equal((await send({ ...projectNote, requestId: link.requestId })).code, 'version_conflict');
        const saved = await send(projectNote);
        assert.equal(saved.status, 'queued');
        assert.equal(
          (await call('propose_change', { ...link, requestId: projectNote.requestId })).code,
          'version_conflict'
        );
        await publish(pool, v, policy);
        const published = await receipt(saved.id);
        assert.equal(published.status, 'verified');
        const recall = {
          query: 'seasonal demand',
          pattern: '\\[project:' + project.id + '\\]',
          scope: 'all',
        };
        const matches = await call('search_notes', recall);
        assert.equal(matches.status, 'complete');
        const match = matches.items.find((h: Hit) => h.text.includes(marker));
        assert.ok(match?.matchedBy.includes('regex'));
        assert.ok(
          (await call('get_note', { id: match.id, revision: match.revision })).markdown.includes(marker)
        );
        assert.deepEqual((await projects()).items, []);
        const verdict = await http(
          'actions/approve_change',
          {
            requestId: 'studio-verdict',
            expectedVersion: 0,
            proposalId: pendingLink.proposalId,
            reason: 'Confirmed',
          },
          reviewer.token
        );
        assert.equal(verdict.status, 200);
        assert.equal((await projects()).items[0].id, project.id);
        assert.deepEqual(await send(projectNote), published);
        await pool.query("UPDATE kb_grants SET expires_at=now() WHERE capability='read'");
        assert.equal((await call('search_notes', recall)).code, 'forbidden');
        await recentError(403, 'forbidden');
        assert.ok(!(await call()).includes(recentTool));
        assert.equal((await receipt(saved.id)).code, 'forbidden');
        assert.equal((await projects()).items[0].id, project.id);
        assert.ok((await call()).includes('propose_change'));
        await pool.query("UPDATE kb_grants SET expires_at=now()+interval '1 hour' WHERE capability='read'");
        proposal = undefined;
        assert.equal((await call('propose_change', link)).code, 'forbidden');
        assert.deepEqual(await call('search_notes', recall), matches);
        console.log(
          'Workspace and Knowledge Base shared session, review, retry keys and independent revocation passed'
        );
        // Promotion keeps both pieces of evidence, even if one note predates the other.
        f.git('fetch', '-q', 'origin', 'main');
        f.git('merge', '--ff-only', 'FETCH_HEAD');
        const inbox = (await notes(pool)).find((n) => n.id === match.id)!;
        const promoted = [
          '---', 'type: source', 'title: Interview', 'Capture ID: buyer-prep',
          'Capture fingerprint: ' + inbox.document.captureFingerprint, '---', 'Interview transcript.',
        ].join('\n');
        f.put('sources/Interview.md', promoted);
        f.git('add', 'sources/Interview.md');
        const update = async () => {
          f.git('commit', '-qm', 'docs: preserve promoted evidence');
          f.git('push', '-q', 'origin', 'main');
          await refresh(pool, v);
        };
        await update();
        const source = (await notes(pool)).find((n) => n.path === 'sources/Interview.md')!;
        assert.notEqual(source.id, inbox.id);
        const provenance = { captureId: 'buyer-prep', inboxId: inbox.id, sourceId: source.id };
        for (const id of [source.id, inbox.id]) {
          const response = await call('get_note', { id, view: 'links' });
          assert.deepEqual(response.provenance, provenance);
          assert.deepEqual(await (await http('notes/' + id + '?view=links')).json(), response);
          assert.equal((await call('get_note', { id, view: 'links' }, hiddenToken)).code, 'forbidden');
        }
        const oldLinks = await call('get_note', { id: inbox.id, view: 'links', revision: inbox.revision });
        assert.equal(oldLinks.provenance, undefined);
        const pairHead = head(v);
        const repeated = await send({ ...projectNote, requestId: 'repeat-after-promotion' });
        await publish(pool, v, policy);
        assert.deepEqual((await receipt(repeated.id)).history.at(-1).ids, [inbox.id]);
        assert.equal(head(v), pairHead);
        const conflicting = { ...projectNote.edits[0], text: 'Different input' };
        assert.equal(
          (await send({ ...projectNote, requestId: 'conflicting-capture', edits: [conflicting] })).code,
          'version_conflict'
        );
        f.git('mv', 'sources/Interview.md', 'sources/Renamed.md');
        await update();
        await refresh(pool, v, encoder, true);
        const movedSource = await call('get_note', { id: source.id, view: 'links' });
        assert.deepEqual(movedSource.provenance, provenance);
        assert.equal(movedSource.path, 'sources/Renamed.md');
        assert.equal((await call('get_note', { id: source.id })).markdown, promoted);
        assert.equal((await call('get_note', { id: inbox.id })).markdown, inbox.document.raw);
        assert.equal((await call('get_note', { id: source.id, view: 'history' })).items.length, 2);
        const pairExport = join(f.root, 'pair-export');
        exportVault(v, head(v), pairExport);
        assert.equal(readFileSync(join(pairExport, movedSource.path), 'utf8'), promoted);
        assert.equal(readFileSync(join(pairExport, inbox.path), 'utf8'), inbox.document.raw);
        console.log('Capture provenance, deduplication, permissions, move, history and export passed');
        // A later correction leaves hand-maintained Markdown alone.
        const then = await call('get_note', { id: pilot.id });
        const followup = await send({
          requestId: 'adjust-schedule',
          expectedVersion: then.version,
          reason: 'Check the interview evidence',
          edits: [{
            op: 'revise', id: pilot.id, revision: then.revision, expectedVersion: then.version,
            before: 'four weeks', after: 'five weeks', evidence: [source.id],
          }],
        });
        await publish(pool, v, policy);
        assert.equal((await receipt(followup.id)).status, 'verified');
        assert.equal(gitBytes(f.repo, 'show', 'main:index.md').toString(), legacyIndex);
        assert.equal(gitBytes(f.repo, 'show', 'main:log.md').toString(), legacyLog);
        assert.equal((await pilotHistory()).items[0].publication.reason, 'Check the interview evidence');
        assert.ok((await call('get_note', { id: pilot.id })).links.some((l: Note) => l.id === source.id));

        // Expanded recall must expose the correction without rewriting pinned history.
        const correctedSnapshot = head(v);
        const correctedNotes = await notes(pool);
        const correctedPilot = correctedNotes.find((n) => n.id === pilot.id);
        const currentSource = correctedNotes.find((n) => n.id === source.id);
        assert.ok(correctedPilot && currentSource);
        assert.notEqual(correctedPilot.revision, then.revision);
        const oldDelivery = 'Delivery takes four weeks.';
        const newDelivery = 'Delivery takes five weeks.';
        const correctedRaw = correctedPilot.document.raw;
        const delivery = markdown(correctedPilot.path, correctedRaw).passages.find(
          (p) => p.text.includes(newDelivery)
        );
        assert.ok(delivery);
        assert.ok(!correctedRaw.includes(oldDelivery));
        const checkDelivery = async () => {
          for (const sentence of [newDelivery, oldDelivery]) {
            const result = await searchBoth({
              query: sentence, pattern: sentence.replace('.', '\\.'),
              scope: 'compiled', recall: 'expanded', context: 'nearby', limit: 100,
            });
            const pilotHits = result.items.filter((item) => item.id === pilot.id);
            for (const hit of pilotHits) {
              assert.equal(hit.revision, correctedPilot.revision);
              assert.ok(hit.context);
              for (const passage of [hit, ...hit.context]) {
                assert.equal(correctedRaw.slice(passage.start, passage.end), passage.text);
                assert.ok(!passage.text.includes(oldDelivery));
              }
              if (sentence === oldDelivery) assert.ok(!hit.matchedBy.includes('regex'));
            }
            if (sentence === newDelivery) {
              const hit = pilotHits.find((item) => item.text.includes(newDelivery));
              assert.ok(hit);
              assert.equal(hit.start, delivery.start);
              assert.equal(hit.end, delivery.end);
              assert.equal(hit.text, delivery.text);
              assert.ok(hit.matchedBy.includes('regex'));
              assert.equal(hit.regexField, 'body');
              assert.ok(hit.citations.some((c) => c.id === source.id && c.revision === currentSource.revision));
            }
          }
        };
        await checkDelivery();
        const pinnedPilot = await call('get_note', { id: pilot.id, revision: then.revision, view: 'markdown' });
        assert.equal(pinnedPilot.id, pilot.id);
        assert.equal(pinnedPilot.revision, then.revision);
        assert.equal(pinnedPilot.markdown, then.markdown);
        assert.ok(pinnedPilot.markdown.includes(oldDelivery));
        assert.ok(!pinnedPilot.markdown.includes(newDelivery));
        assert.equal(await refresh(pool, v, encoder, true), correctedSnapshot);
        await checkDelivery();
        pilotRecovery = {
          pilot: correctedPilot,
          source: currentSource,
          previousRevision: then.revision,
          previousMarkdown: then.markdown,
        };

        // Amendment targets must survive fragment parsing and exactly one decoding pass.
        {
          f.git('fetch', '-q', 'origin', 'main');
          f.git('merge', '--ff-only', 'FETCH_HEAD');
          const cases = [
            {
              sourcePath: 'sources/Quote#2.md', notePath: 'wiki/HashQuote.md',
              requestId: 'amend-hash-quote', target: '[[sources/Quote%232]]',
              before: 'The beacon flashes once.', after: 'The beacon flashes twice.',
            },
            {
              sourcePath: 'sources/Quote%232.md', notePath: 'wiki/PercentQuote.md',
              requestId: 'amend-percent-quote', target: '[[sources/Quote%25232]]',
              before: 'The bell rings once.', after: 'The bell rings three times.',
            },
          ];
          for (const item of cases) {
            f.put(item.sourcePath, item.after + '\n');
            f.put(item.notePath, item.before + '\n');
            f.git('add', item.sourcePath, item.notePath);
          }
          await update();
          const initial = await notes(pool);
          const fixtureNote = (path: string) => {
            const note = initial.find((n) => n.path === path);
            assert.ok(note, path);
            return note;
          };
          const plain = fixtureNote('sources/Quote.md');
          assert.equal(plain.id, quote.id);
          const amendments = cases.map((item) => ({
            ...item, source: fixtureNote(item.sourcePath), note: fixtureNote(item.notePath),
          }));
          const sources = [plain, ...amendments.map((item) => item.source)];
          assert.equal(new Set(sources.map((n) => n.id)).size, 3);
          for (const { requestId, note, source, before, after } of amendments) {
            assert.equal(note.document.scope, 'compiled');
            assert.equal(source.document.scope, 'sources');
            const queued = await send({
              requestId, expectedVersion: note.version, reason: 'Confirm the recorded signal',
              edits: [{
                op: 'revise', id: note.id, revision: note.revision, expectedVersion: note.version,
                before, after, evidence: [source.id],
              }],
            });
            assert.equal(queued.status, 'queued');
            await publish(pool, v, policy);
            assert.equal((await receipt(queued.id)).status, 'verified');
          }
          const revision = head(v);
          assert.equal(await refresh(pool, v, encoder, true), revision);
          const indexed = await notes(pool);
          const directory = join(f.root, 'amendment-citation-export');
          exportVault(v, revision, directory);
          const exported: Note[] = indexed.map((n) => ({
            ...n, document: markdown(n.path, readFileSync(join(directory, n.path), 'utf8')),
          }));
          resolveLinks(exported, new Set(tree(v.repo, revision).keys()));
          for (const { note, source, target, after } of amendments) {
            for (const rows of [indexed, exported]) {
              const revised = rows.find((n) => n.id === note.id);
              assert.ok(revised);
              assert.notEqual(revised.revision, note.revision);
              assert.ok(revised.document.raw.startsWith(after + '\n'));
              assert.ok(revised.document.raw.endsWith(' — Confirm the recorded signal (' + target + ')\n'));
              assert.deepEqual(
                revised.document.links.map((link) => [link.id, link.revision]),
                [[source.id, source.revision]],
                note.path
              );
            }
          }
          const amendedIds = new Set(amendments.map((item) => item.note.id));
          for (const source of sources) {
            const links = await call('get_note', { id: source.id, view: 'links' });
            assert.deepEqual(
              links.backlinks.map((n: Note) => n.id).filter((id: string) => amendedIds.has(id)),
              amendments.filter((item) => item.source.id === source.id).map((item) => item.note.id),
              source.path
            );
          }
        }

        // Assistant-written diagrams use the existing, evidence-backed revision contract.
        {
          f.git('fetch', '-q', 'origin', 'main');
          f.git('merge', '--ff-only', 'FETCH_HEAD');
          const tools = (await request()).tools;
          assert.match(tools.find((t: { name: string }) => t.name === 'save_notes').description, /flowchart TD/);
          const anchor = 'Where should this change go after QA?';
          const example = (kind: Kind) => mermaid({ kind, labels: presets[kind] });
          const original = [
            '---', 'title: Software Factory', 'custom: keep # comment', '---', anchor, '',
            'Keep this paragraph.', '', 'Keep this paragraph.', '', example('Flow'), '', example('Hierarchy'), '',
            '<img src="https://invalid.example/pixel">', '', '```mermaid', 'click N1 "https://invalid.example"', '```',
            '', '[[sources/Checks]]', '', 'Boundary '.repeat(470),
          ].join('\r\n');
          const evidence = 'After QA, proceed to Code review or Fix and retest. Include regression checks.';
          f.put('wiki/Factory.md', original);
          f.put('sources/Checks.md', evidence);
          f.git('add', 'wiki/Factory.md', 'sources/Checks.md');
          await update();
          const diagram = mermaid({ kind: 'Decision', labels: ['Did QA pass?', 'Code review', 'Fix and retest'] });
          const corrected = diagram.replace('Fix and retest', 'Fix and retest including regression checks');
          const locate = async (query: string, path: string) => {
            const result = await call('search_notes', { query, scope: 'all' });
            const match = result.items.find((note: Note) => note.path === path);
            assert.ok(match);
            return match.id as string;
          };
          const id = await locate('Software Factory', 'wiki/Factory.md');
          const evidenceId = await locate('regression checks', 'sources/Checks.md');
          const read = async (revision?: string) => {
            const input = { id, revision, view: 'markdown' };
            const result = await call('get_note', input);
            assert.ok(result.nextCursor);
            let part = result;
            while (part.nextCursor) {
              part = await call('get_note', { ...input, cursor: part.nextCursor });
              result.markdown += part.markdown;
            }
            return result;
          };
          const first = await read();
          assert.equal(first.markdown, original);
          assert.equal((await call('get_note', { id: evidenceId })).markdown, evidence);
          const amendment = (requestId: string, base: Note, before: string, after: string) => ({
            requestId, reason: 'Show the QA decision from Checks', expectedVersion: base.version,
            edits: [{ op: 'revise', id, expectedVersion: base.version, revision: base.revision, evidence: [evidenceId], before, after }],
          });
          const apply = async (input: ReturnType<typeof amendment>, expected: string) => {
            const saved = await send(input);
            assert.ok(saved.id, JSON.stringify(saved));
            assert.equal((await send(input)).id, saved.id);
            await publish(pool, v, policy);
            const result = await receipt(saved.id);
            assert.equal(result.status, 'verified');
            const current = await read();
            assert.equal(current.revision, result.history.at(-1).revision);
            assert.equal(current.markdown.slice(0, expected.length), expected);
            assert.match(current.markdown.slice(expected.length), /^\n\nAmended \d{4}-\d\d-\d\d — Show the QA decision from Checks \(\[\[sources\/Checks\]\]\)\n$/);
            assert.equal((await send(input)).id, saved.id);
            return current;
          };
          const ambiguous = amendment('factory-ambiguous', first, 'Keep this paragraph.', diagram);
          assert.equal((await send(ambiguous)).code, 'version_conflict');
          const insert = amendment('factory-insert', first, anchor, anchor + '\n\n' + diagram);
          assert.equal((await call('save_notes', insert, hiddenToken)).code, 'forbidden');
          const second = await apply(insert, original.replace(anchor, anchor + '\n\n' + diagram));
          assert.equal((await send({ ...insert, requestId: 'factory-stale' })).code, 'version_conflict');
          const third = await apply(amendment('factory-revise', second, diagram, corrected), second.markdown.replace(diagram, corrected));
          assert.equal((await read(first.revision)).markdown, original);
          assert.equal((await read(second.revision)).markdown, second.markdown);
          const directory = join(f.root, 'diagram-export');
          exportVault(v, head(v), directory);
          const raw = readFileSync(join(directory, 'wiki/Factory.md'), 'utf8');
          assert.equal(raw, third.markdown);
          assert.deepEqual(blocks(raw).flatMap(b => b.attrs ? [b.attrs.data.kind] : []), ['Decision','Flow','Hierarchy']);
          await exerciseDiagrams(url, client.token, () => publish(pool, v, policy));
          const latest = await read();
          assert.equal(latest.version, 5);
          const versions = await call('get_note', { id, view: 'history' });
          const restored = await read(versions.items[1].revision);
          assert.equal(restored.version, 4);
          assert.ok(restored.markdown.startsWith(second.markdown + '\n\nAmended '));
          assert.equal((await read(third.revision)).markdown, third.markdown);
          assert.equal((await call('get_note', { id: evidenceId })).markdown, evidence);
          const edited = diagram.replace('Code review', 'Superseded');
          assert.ok(latest.markdown.startsWith(restored.markdown.replace(diagram, edited) + '\n\nAmended '));
          const held = await send({ ...amendment('factory-held', latest, edited, corrected), hold: true });
          await publish(pool, v, policy);
          assert.equal((await receipt(held.id)).status, 'held');
          assert.equal((await read()).revision, latest.revision);
          console.log('Assistant diagram publication, export, touch editing and verified restore passed');
        }

        const waiting = await thought('awaiting-review', true);
        await publish(pool, v, policy);
        assert.equal((await receipt(waiting.id)).status, 'held');
        const snapshot = head(v);
        const dest = join(f.root, 'summary-export');
        const summaries = (sha = snapshot, directory = dest) =>
          execFileSync(process.execPath, ['server/knowledge-cli.ts', 'export-with-summaries', sha, directory], {
            env: {
              PATH: process.env.PATH,
              INTELLI_KB_CONFIG: configFile,
              INTELLI_DATABASE_URL: `postgresql://postgres@127.0.0.1:${pool.options.port}/postgres`,
              PGPASSWORD: String(pool.options.password),
            },
            stdio: 'pipe',
          });
        assert.throws(() => summaries(f.first));
        await stale(pool, v);
        assert.throws(() => summaries());
        assert.ok(!existsSync(dest));
        await refresh(pool, v);
        await pool.query('UPDATE kb_collections SET revision=$3 WHERE owner=$1 AND collection=$2', [...scope, f.first]);
        assert.throws(() => summaries());
        assert.ok(!existsSync(dest));
        await pool.query('UPDATE kb_collections SET revision=$3 WHERE owner=$1 AND collection=$2', [...scope, snapshot]);
        const alias = join(f.root, 'repo-link');
        symlinkSync(v.repo, alias);
        assert.throws(() => summaries(snapshot, join(alias, 'unsafe')));
        assert.ok(!existsSync(join(v.repo, 'unsafe')));
        assert.match(summaries().toString(), /with summaries/);
        assert.throws(() => summaries());
        for (const path of tree(f.repo, snapshot).keys())
          assert.deepEqual(readFileSync(join(dest, 'vault', path)), gitBytes(f.repo, 'show', snapshot + ':' + path));
        const index = readFileSync(join(dest, 'index.md'), 'utf8');
        const log = readFileSync(join(dest, 'log.md'), 'utf8');
        assert.ok(index.includes('(vault/wiki/Research%20%28A%29%20%231.md)'));
        assert.ok(index.includes('(vault/index.md)') && index.includes('(vault/log.md)'));
        assert.doesNotMatch(index, /<img>|\[bad\]|secret\.md|wiki\/Other\.md/);
        assert.ok(index.includes('&#93;') && index.includes('&#60;img&#62;'));
        assert.ok(log.includes('wiki/Other.md') && log.includes('wiki/Moved.md'));
        assert.ok(log.includes(followup.id) && log.includes('Check the interview evidence'));
        assert.ok(log.includes(client.id) && log.includes(result.requestedAt) && log.includes(pilot.revision));
        for (const excluded of [waiting.id, duplicate.id, repeated.id, 'secret.md']) assert.ok(!log.includes(excluded));
        assert.equal(head(v), snapshot);
        console.log('Scoped summary export, original bytes, escaping and stale snapshot refusal passed');

        // Add legacy revisions after all fixed-count and ranking fixtures have been checked.
        f.git('fetch', '-q', 'origin', 'main');
        f.git('merge', '--ff-only', 'FETCH_HEAD');
        const harborPath = 'wiki/Harbor.md';
        const harborText = 'The harbor beacon flashes twice at midnight.';
        const harborBody = [
          '# Lighthouse log 🚢', '', harborText, '',
          'See [[sources/Quote]] and [the checklist](Checklist.md).', '',
          '---', 'title: Body title', 'aliases: [Body alias]', 'type: generated-housekeeping',
          'source: Body source', 'URL: https://example.invalid/body', 'date: 2025-03-01',
          'Capture ID: buyer-prep', 'Capture fingerprint: body-only', 'conflicting: true', '---', '',
        ].join('\r\n');
        const harborRaw = '\uFEFF' + harborBody;
        const commitHarbor = (raw: string, message: string) => {
          f.put(harborPath, raw);
          f.git('add', harborPath);
          f.git('commit', '-qm', message);
          f.git('push', '-q', 'origin', 'main');
          return f.git('rev-parse', 'HEAD');
        };
        const harborFirst = commitHarbor(harborRaw, 'test: add synthetic legacy harbor note');
        assert.equal(await refresh(pool, v), harborFirst);
        const harbor = (await notes(pool)).find((n) => n.path === harborPath);
        assert.ok(harbor);
        assert.equal(harbor.version, 1);
        assert.equal(harbor.revision, harborFirst);
        const originalHarbor = harbor.document;
        assert.equal(originalHarbor.raw, harborRaw);
        assert.equal(originalHarbor.bodyStart, 0);
        assert.equal(originalHarbor.title, 'Harbor');
        assert.equal(originalHarbor.scope, 'compiled');
        assert.deepEqual(originalHarbor.aliases, []);
        assert.equal(originalHarbor.noteType, undefined);
        assert.equal(originalHarbor.source, undefined);
        assert.equal(originalHarbor.date, undefined);
        assert.equal(originalHarbor.captureId, undefined);
        assert.equal(originalHarbor.captureFingerprint, undefined);
        assert.equal(originalHarbor.conflicting, false);
        assert.ok(originalHarbor.anchors.includes('Lighthouse log 🚢'));
        for (const passage of originalHarbor.passages)
          assert.equal(harborRaw.slice(passage.start, passage.end), passage.text);
        assert.deepEqual(originalHarbor.links.map(({ id, start }) => ({ id, start })), [
          { id: quote.id, start: harborRaw.indexOf('[[sources/Quote]]') },
          { id: find('Checklist').id, start: harborRaw.indexOf('[the checklist]') },
        ]);
        const harborLinks = await call('get_note', { id: harbor.id, view: 'links' });
        assert.ok(harborLinks.links.some((item: Note) => item.id === quote.id));
        const quoteLinks = await call('get_note', { id: quote.id, view: 'links' });
        assert.ok(quoteLinks.backlinks.some((item: Note) => item.id === harbor.id));
        for (const scopeName of [undefined, 'compiled'] as const) {
          const input: Record<string, string | number> = { query: harborText };
          if (scopeName !== undefined) input.scope = scopeName;
          const found = await searchBoth(input);
          const hit: (typeof found.items)[number] | undefined = found.items.find(
            (item) => item.id === harbor.id && item.text === harborText
          );
          assert.ok(hit);
          assert.ok('title' in hit, 'The search hit must expose the filename-stem title');
          assert.equal(hit.title, 'Harbor');
          assert.equal(hit.revision, harborFirst);
          assert.deepEqual(hit.matchedBy, ['semantic', 'regex']);
          assert.equal(hit.start, harborRaw.indexOf(harborText));
          assert.equal(hit.end, hit.start + harborText.length);
          assert.equal(harborRaw.slice(hit.start, hit.end), harborText);
          assert.ok(hit.citations.some((c) => c.id === quote.id && c.revision === quote.revision));
        }
        assert.equal((await call('get_note', { id: harbor.id }, hiddenToken)).code, 'forbidden');
        assert.equal((await call('search_notes', { query: harborText }, hiddenToken)).code, 'forbidden');
        const harborHeader = '\uFEFF--- \t\r\ntitle: Beacon register\r\naliases: [Signal book]\r\nsource: Observatory\r\n---\r\n';
        const harborUpdated = harborHeader + harborBody;
        const harborSecond = commitHarbor(harborUpdated, 'test: declare metadata at the same path');
        const sourceHistory = git(v.repo, 'rev-list', 'main');
        assert.equal(await refresh(pool, v), harborSecond);
        assert.equal(await refresh(pool, v, encoder, true), harborSecond);
        const harborRows = (await notes(pool)).filter((n) => n.path === harborPath);
        assert.equal(harborRows.length, 1);
        const currentHarbor = harborRows[0];
        assert.equal(currentHarbor.id, harbor.id);
        assert.equal(currentHarbor.version, 2);
        assert.equal(currentHarbor.revision, harborSecond);
        assert.equal(currentHarbor.document.title, 'Beacon register');
        assert.deepEqual(currentHarbor.document.aliases, ['Signal book']);
        assert.equal(currentHarbor.document.source, 'Observatory');
        assert.equal(currentHarbor.document.bodyStart, harborHeader.length);
        assert.equal(currentHarbor.document.raw.slice(currentHarbor.document.bodyStart), harborBody);
        const harborHistory = await call('get_note', { id: harbor.id, view: 'history' });
        assert.deepEqual(harborHistory.items.map((item: Note) => [item.revision, item.path]), [
          [harborSecond, harborPath], [harborFirst, harborPath],
        ]);
        for (const [revision, raw] of [[harborFirst, harborRaw], [harborSecond, harborUpdated]] as const) {
          const pinned = await call('get_note', { id: harbor.id, revision, view: 'markdown' });
          assert.equal(pinned.id, harbor.id);
          assert.equal(pinned.revision, revision);
          assert.equal(pinned.markdown, raw);
          const directory = join(f.root, 'harbor-export-' + revision);
          exportVault(v, revision, directory);
          assert.deepEqual(readFileSync(join(directory, harborPath)), Buffer.from(raw));
          assert.deepEqual(gitBytes(v.repo, 'show', revision + ':' + harborPath), Buffer.from(raw));
        }
        assert.equal(head(v), harborSecond);
        assert.equal(git(v.repo, 'rev-list', 'main'), sourceHistory);
        console.log('Legacy Markdown retrieval, exact offsets, metadata transition, history and export passed');

        // Exercise the cutoff with a full tied group and duplicate display titles.
        const recentPaths = Array.from({ length: 23 }, (_, i) => 'wiki/Recent-' + i + '.md');
        for (const [i, path] of recentPaths.entries()) {
          f.put(path, '---\ntitle: Shared heading\n---\nSynthetic entry ' + i + '.\n');
        }
        f.put(reportPath, currentReport + 'Latest maintenance entry.\n');
        f.git('add', reportPath, ...recentPaths);
        await update();
        const recentRows = await notes(pool);
        assert.ok(recentRows.filter((n) => recentPaths.includes(n.path)).length > 20);
        const deletedResearch = find('Research');
        assert.ok(!recentRows.some((row) => row.id === deletedResearch.id));
        // Give deleted and superseded revisions the two newest clocks. Neither
        // may consume a slot, even before the housekeeping exclusion and tie.
        // Restore original timestamps before the existing recovery comparison.
        const clocks = (await pool.query<{ id: string; revision: string; recorded: string }>(
          `SELECT id, revision, recorded::text AS recorded FROM kb_revisions
           WHERE owner=$1 AND collection=$2`, scope
        )).rows;
        assert.ok(clocks.some((row) => row.id === deletedResearch.id && row.revision === deletedResearch.revision));
        assert.ok(clocks.some((row) => row.id === harbor.id && row.revision === harborFirst));
        try {
          const changedClocks = await pool.query<{ id: string; revision: string; recorded: Date }>(
            `UPDATE kb_revisions SET recorded = CASE
               WHEN id=$8 AND revision=$9 THEN timestamptz '2100-01-05 00:00:00+00'
               WHEN id=$3 AND revision=$4 THEN timestamptz '2100-01-04 00:00:00+00'
               WHEN path=$5 THEN timestamptz '2100-01-03 00:00:00+00'
               WHEN path=$6 THEN timestamptz '2100-01-02 00:00:00+00'
               ELSE timestamptz '2100-01-01 00:00:00+00' END
             WHERE owner=$1 AND collection=$2 AND
               ((id=$3 AND revision=$4) OR path=$5 OR path=ANY($7::text[]) OR (id=$8 AND revision=$9))
             RETURNING id, revision, recorded`,
            [...scope, harbor.id, harborFirst, reportPath, recentPaths[0], recentPaths,
              deletedResearch.id, deletedResearch.revision]
          );
          const changedClock = (id: string, revision: string) => changedClocks.rows.find(
            (row) => row.id === id && row.revision === revision
          )?.recorded.toISOString();
          assert.equal(changedClock(deletedResearch.id, deletedResearch.revision), '2100-01-05T00:00:00.000Z');
          assert.equal(changedClock(harbor.id, harborFirst), '2100-01-04T00:00:00.000Z');
          const timed = await notes(pool);
          const page = await recentBoth();
          assert.equal(page.items.length, 20);
          assert.deepEqual(page.items, expectedRecent(timed));
          assert.equal(page.items[0].path, recentPaths[0]);
          assert.equal(page.items[0].recorded, '2100-01-02T00:00:00.000Z');
          assert.ok(!page.items.some((item) => item.id === deletedResearch.id || item.id === harbor.id));
          assert.ok(!page.items.some((item) => item.id === report.id));
          const tiedIds = timed.filter((row) => recentPaths.slice(1).includes(row.path))
            .map((row) => row.id).sort();
          assert.equal(tiedIds.length, 22);
          assert.deepEqual(page.items.slice(1).map((item) => item.id), tiedIds.slice(0, 19));
          assert.equal(new Set(page.items.map((item) => item.id)).size, 20);
          assert.ok(page.items.every((item) => item.title === 'Shared heading'));
          assert.ok(page.items.every((item) => recentPaths.includes(item.path)));
          assert.deepEqual(await recentBoth(), page);
          const freshReaders = [connectAs('kb_read', password), connectAs('kb_read', password)];
          try {
            const [firstRead, secondRead] = await Promise.all(freshReaders.map((db) =>
              knowledge(db, null, current, recentTool, {}, offline)
            ));
            assert.deepEqual(firstRead, page);
            assert.deepEqual(secondRead, page);
            assert.deepEqual(firstRead, secondRead);
          } finally {
            await Promise.all(freshReaders.map((db) => db.end()));
          }
          console.log('Recent notes: deleted and superseded clocks, tied cutoff and fresh readers passed');
        } finally {
          await pool.query(
            `UPDATE kb_revisions AS r SET recorded=c.recorded::timestamptz
             FROM jsonb_to_recordset($3::jsonb) AS c(id text, revision text, recorded text)
             WHERE r.owner=$1 AND r.collection=$2 AND r.id=c.id AND r.revision=c.revision`,
            [...scope, JSON.stringify(clocks)]
          );
        }
        assert.deepEqual(await notes(pool), recentRows);
        assert.equal(f.git('status', '--porcelain'), '?? scratch.txt');
        console.log('Holds, revoked grants, external edits, recovery and scoped revert passed');
      } finally {
        web.close();
        rpc.close();
        await reader.end();
        await writer.end();
      }
    },
    async (original, copy) => {
      const waiting = (
        await original.query<{ id: string }>(
          "SELECT id FROM kb_requests WHERE owner=$1 AND collection=$2 AND client=$3 AND request='awaiting-review'",
          [...scope, client.id]
        )
      ).rows[0];
      assert.ok(waiting?.id);
      const heldReceipt = async (db: pg.Pool) => {
        const receipt = knowledgeTools.get_note_change.output.parse(
          await knowledge(db, null, current, 'get_note_change', { id: waiting.id })
        );
        assert.equal(receipt.id, waiting.id);
        assert.equal(receipt.requestId, 'awaiting-review');
        assert.equal(receipt.status, 'held');
        assert.ok(receipt.history.length > 0);
        return receipt;
      };
      const originalReceipt = await heldReceipt(original);
      const bundle = join(f.root, 'restore.bundle');
      writeFileSync(bundle, encryptedCopy(gitBytes(v.repo, 'bundle', 'create', '-', '--all')), {
        mode: 0o600,
      });
      const restored = { ...v, repo: join(f.root, 'recovered.git') };
      git(f.root, 'clone', '-q', '--mirror', bundle, restored.repo);
      assert.equal(head(restored), head(v));
      await copy.query('DELETE FROM kb_vectors WHERE owner=$1 AND collection=$2', scope);
      await refresh(copy, restored, encoder, true);
      assert.deepEqual(await notes(copy), await notes(original));

      assert.ok(pilotRecovery);
      const { pilot, source, previousRevision, previousMarkdown } = pilotRecovery;
      const newDelivery = 'Delivery takes five weeks.';
      const oldDelivery = 'Delivery takes four weeks.';
      const raw = pilot.document.raw;
      const delivery = markdown(pilot.path, raw).passages.find((p) => p.text.includes(newDelivery));
      assert.ok(delivery);
      assert.equal(source.path, 'sources/Renamed.md');
      assert.notEqual(previousRevision, pilot.revision);
      assert.ok(previousMarkdown.includes(oldDelivery));
      const checkRecoveredPilot = async (db: pg.Pool) => {
        const currentNotes = await notes(db);
        const currentPilot = currentNotes.find((n) => n.id === pilot.id);
        const currentSource = currentNotes.find((n) => n.path === 'sources/Renamed.md');
        assert.ok(currentPilot && currentSource);
        assert.equal(currentPilot.revision, pilot.revision);
        assert.equal(currentPilot.document.raw, raw);
        assert.equal(currentSource.id, source.id);
        assert.equal(currentSource.revision, source.revision);
        const result = knowledgeTools.search_notes.output.parse(
          await knowledge(db, null, current, 'search_notes', {
            query: newDelivery, pattern: newDelivery.replace('.', '\\.'),
            scope: 'compiled', recall: 'expanded', context: 'nearby', limit: 100,
          })
        );
        assert.equal(result.status, 'complete');
        assert.equal(result.stale, false);
        const pilotHits = result.items.filter((item) => item.id === pilot.id);
        const corrected = pilotHits.find((item) => item.text.includes(newDelivery));
        assert.ok(corrected);
        assert.equal(corrected.path, pilot.path);
        assert.equal(corrected.text, delivery.text);
        assert.equal(corrected.start, delivery.start);
        assert.equal(corrected.end, delivery.end);
        assert.ok(corrected.matchedBy.includes('regex'));
        assert.equal(corrected.regexField, 'body');
        assert.ok(corrected.citations.some((c) => c.id === source.id && c.revision === source.revision));
        for (const hit of pilotHits) {
          assert.equal(hit.revision, pilot.revision);
          assert.ok(hit.context);
          for (const passage of [hit, ...hit.context]) {
            assert.equal(raw.slice(passage.start, passage.end), passage.text);
            assert.ok(!passage.text.includes(oldDelivery));
          }
        }
        const pinned = await knowledge(db, null, current, 'get_note', {
          id: pilot.id, revision: previousRevision, view: 'markdown',
        });
        assert.equal(pinned.id, pilot.id);
        assert.equal(pinned.revision, previousRevision);
        assert.equal(pinned.markdown, previousMarkdown);
        return { pilotHits, markdown: pinned.markdown };
      };
      const originalPilot = await checkRecoveredPilot(original);
      assert.deepEqual(await checkRecoveredPilot(copy), originalPilot);

      const recall = async (db: pg.Pool) => (await knowledge(db, null, current, 'search_notes', query)).items;
      assert.deepEqual(await recall(copy), await recall(original));
      assert.deepEqual(await heldReceipt(copy), originalReceipt);
      console.log('Encrypted Git and PostgreSQL restore, reindex, held receipt and recall passed');
    }
  );
} finally {
  f.close();
}
