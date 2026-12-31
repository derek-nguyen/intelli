import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { remote, verifyRole } from '../server/remote.ts';
import { isolated } from './postgres.ts';
import { studioAreas } from '../ontology/studio.ts';
import { lock, transaction, insert } from '../server/db.ts';

const token = randomBytes(32).toString('hex');
const expiresAt = new Date(Date.now() + 3600000).toISOString();
const expired = '2020-01-01T00:00:00Z';
const client = { id: 'composio-test', token, expiresAt };
const viewer = { id: 'shared-reader', token: randomBytes(32).toString('hex'), expiresAt };
const binding = { clients: [client, viewer], enabled: true, owner: 'studio', audience: 'intelli-mcp' };
const views = ['get_goals', 'get_today', 'get_evidence', 'get_decisions', 'get_opportunities', 'get_income'];
const scope = { goalId: 'income', metricId: 'ownership-income', unit: 'USD', period: '2025' };
const report = { id: 'annual', ...scope, expiresAt };
const proposal = { id: 'suggest', expiresAt };
const both = { clientId: client.id, report, proposal };
const measurement = {
  ...scope,
  value: 78000,
  source: 'Studio test',
  observedOn: '2026-01-05',
  requestId: 'measure',
  expectedVersion: 5,
};
const suggestion = {
  requestId: 'suggest',
  expectedVersion: 6,
  reason: 'Studio test',
  change: {
    action: 'set_milestone',
    goalId: 'income',
    metricId: 'ownership-income',
    unit: 'USD',
    value: 175000,
    tier: 'target',
  },
};

await isolated(async (pool, connectAs) => {
  const password = randomBytes(26).toString('hex');
  await pool.query(`
    CREATE ROLE studio_reader LOGIN PASSWORD '${password}';
    CREATE ROLE studio_writer LOGIN PASSWORD '${password}';
    GRANT SELECT ON intelli_records,intelli_events TO studio_reader,studio_writer;
    GRANT INSERT ON intelli_records,intelli_events TO studio_writer;
    GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO studio_writer;
  `);
  const reader = connectAs('studio_reader', password);
  const writer = connectAs('studio_writer', password);
  await verifyRole(reader, false);
  await verifyRole(writer, true);
  await assert.rejects(verifyRole(reader, true));
  await assert.rejects(verifyRole(writer, false));
  await assert.rejects(verifyRole(pool, true));
  let grants: unknown = both;
  let config: unknown;
  const server = remote(
    reader,
    writer,
    () => config,
    () => grants, true
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  function send(params?: object, key = token, path = '/mcp', extra: Record<string, string> = {}) {
    return fetch(base + path, {
      method: 'POST',
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        ...(key ? { authorization: 'Bearer ' + key } : {}),
        'x-client': 'reviewer',
        ...extra,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: params ? 'tools/call' : 'tools/list', params }),
    });
  }
  async function invoke(name: string, args: object) {
    const response = await send({ name, arguments: args });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.ok(!JSON.stringify(result).includes(token));
    return result.result.structuredContent;
  }
  async function names(key = token) {
    return (await (await send(undefined, key)).json()).result.tools.map((t: { name: string }) => t.name);
  }
  async function api(path: string, body?: object, key = token) {
    const response = await fetch(base + '/api/v1/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const value = await response.json();
    assert.match(response.headers.get('cache-control')!, /no-store/);
    if (value.code) assert.ok(response.status >= 400);
    else assert.equal(response.status, 200);
    return value;
  }
  const record = (patch = {}) => invoke('record_progress', { ...measurement, ...patch });
  const propose = () => invoke('propose_change', suggestion);
  try {
    for (config of [
      undefined,
      { ...binding, enabled: false },
      { ...binding, owner: 'other' },
      { ...binding, audience: 'reader' },
      { ...binding, clients: [{ ...client, expiresAt: expired }] },
      { ...binding, clients: [{ ...client, reviewer: true }] },
      { ...binding, clients: [client, { ...viewer, token }] },
    ]) {
      assert.equal((await send()).status, 401);
      assert.equal((await send({ name: 'record_progress', arguments: measurement })).status, 401);
    }
    config = binding;
    grants = both;
    for (const invalid of ['', randomBytes(32).toString('hex')])
      assert.equal((await send(undefined, invalid)).status, 401);
    for (const path of ['/api/actions/approve_change', '/mcp?url=https://example.invalid', '/'])
      assert.equal((await send(undefined, token, path)).status, 403);
    assert.equal((await send(undefined, token, '/mcp', { origin: 'https://example.invalid' })).status, 403);
    assert.deepEqual(await Promise.all([names(), names(viewer.token)]), [
      [...views, 'propose_change', 'record_progress'],
      views,
    ]);
    assert.equal((await api('capabilities', undefined, '')).code, 'unauthorized');
    assert.deepEqual((await api('capabilities')).tools, await names());
    assert.deepEqual((await api('capabilities', undefined, viewer.token)).tools, views);
    for (const view of views) {
      const day = '2026-01-05';
      assert.deepEqual(await api(view.slice(4) + '?day=' + day), await invoke(view, { day }));
    }
    const income = await api('income?year=2025&currency=USD&day=2026-01-05');
    assert.equal(income.items[0].business, 78000);
    assert.equal((await api('income?year=2025&day=2026-05-01')).items[0].business, null);
    assert.deepEqual(await api('evidence?id=restricted'), await api('evidence?id=absent'));
    assert.equal((await api('goals?limit=1&limit=1')).code, 'invalid_input');
    assert.equal((await api('goals?owner=admin')).code, 'invalid_input');
    for (const route of ['approve_change','reject_change','create_goal','set_milestone','create_area','link_area'])
      assert.equal((await api('actions/' + route, {})).code, 'forbidden');
    assert.equal((await api('actions/record_progress', measurement, viewer.token)).code, 'forbidden');
    // Exercise a scheduled review as well as the due interview in legacy Today.
    await pool.query(`UPDATE intelli_records SET payload=jsonb_set(payload,'{review}','"2026-01-05"')
      WHERE kind='Decision' AND payload ? 'review'`);
    const day = '2026-01-05';
    const legacy = await invoke('get_today', { day });
    assert.deepEqual(
      legacy.items.map((r: { type: string }) => r.type),
      ['Commitment', 'Decision']
    );
    assert.deepEqual(legacy.items[0].goalIds, ['income', 'lead']);
    const goalsBefore = await invoke('get_goals', { day });
    await transaction(pool, async (db) => {
      for (const row of studioAreas()) await insert(db, 'studio', row);
      const common = { effective: day, recorded: day, source: 'fixture', scope: 'personal' };
      await insert(db, 'studio', {
        ...common,
        type: 'Initiative',
        id: 'free',
        label: 'Free',
        goals: ['lead'],
      });
      await insert(db, 'studio', { ...common, type: 'Area', id: 'hidden', label: 'A', scope: 'deal' });
      await insert(db, 'studio', {
        ...common,
        type: 'AreaInitiative',
        id: 'hiddenArea',
        area: 'hidden',
        initiative: 'free',
        label: 'Hidden endpoint',
      });
      await insert(db, 'studio', {
        ...common,
        type: 'AreaInitiative',
        id: 'hiddenLink',
        area: 'finance',
        initiative: 'free',
        label: 'Hidden link',
        scope: 'deal',
      });
    });
    const today = (args: object) => invoke('get_today', { day, ...args });
    const areas = await today({ workspace: 'areas' });
    assert.deepEqual(
      areas.items.map((a: { id: string }) => a.id),
      ['business', 'finance']
    );
    const projects = await today({ workspace: 'projects' });
    assert.deepEqual(
      projects.items.map((p: { id: string; areaIds: string[] }) => [p.id, p.areaIds]),
      [
        ['free', []],
        ['studio', ['business', 'finance']],
      ]
    );
    const week = await today({ workspace: 'week', areaId: 'finance' });
    assert.deepEqual(week, await today({ workspace: 'today', areaId: 'finance' }));
    assert.deepEqual(
      week.items.map((r: { id: string }) => r.id),
      ['interview']
    );
    assert.deepEqual(await invoke('get_today', { day }), legacy);
    assert.deepEqual(await invoke('get_goals', { day }), goalsBefore);
    async function visiblePages() {
      const pages = [];
      for (const filter of [
        { workspace: 'areas' },
        { workspace: 'projects' },
        { workspace: 'projects', unassigned: true },
        { workspace: 'week' },
        { workspace: 'history' },
      ]) {
        let cursor;
        do {
          const response = await send({ name: 'get_today', arguments: { day, ...filter, limit: 1, cursor } });
          const { result } = await response.json();
          assert.ok(!result.isError);
          pages.push(result);
          cursor = result.structuredContent.nextCursor;
        } while (cursor);
      }
      return pages;
    }
    const visible = await visiblePages();
    await pool.query(
      "UPDATE intelli_records SET owner='omitted' WHERE id IN ('hidden','hiddenArea','hiddenLink')"
    );
    assert.deepEqual(await visiblePages(), visible);
    const areaSuggestion = {
      requestId: 'area',
      expectedVersion: 0,
      reason: 'Group work',
      change: { action: 'create_area', label: 'Learning' },
    };
    const suggestArea = () => invoke('propose_change', areaSuggestion);
    const deniedArea = await send({ name: 'propose_change', arguments: areaSuggestion }, viewer.token);
    assert.equal((await deniedArea.json()).result.structuredContent.code, 'forbidden');
    const refused = await send({ name: 'record_progress', arguments: measurement }, viewer.token);
    assert.equal((await refused.json()).result.structuredContent.code, 'forbidden');
    assert.equal((await invoke('get_evidence', { id: 'restricted' })).code, 'not_found');
    assert.equal((await invoke('get_goals', { goalId: 'income' })).items[0].version, 5);
    for (const name of [
      'approve_change',
      'reject_change',
      'create_goal',
      'set_milestone',
      'create_area',
      'link_area',
    ])
      assert.equal((await invoke(name, {})).code, 'forbidden');
    for (const patch of [{ goalId: 'x' }, { metricId: 'gross' }, { unit: 'CAD' }, { period: '2024' }])
      assert.equal((await record(patch)).code, 'forbidden');
    assert.equal((await record({ client: 'reviewer' })).code, 'invalid_input');
    // Force a grant change while a valid request is queued behind the owner lock.
    const blocker = await pool.connect();
    try {
      await blocker.query('BEGIN');
      await lock(blocker, 'studio');
      const waiting = Promise.all([record(), suggestArea(),
        api('actions/record_progress', measurement), api('actions/propose_change', areaSuggestion)]);
      for (
        let i = 0;
        (await pool.query("SELECT 1 FROM pg_locks WHERE locktype='advisory' AND NOT granted")).rows.length <
        4;
        i++
      ) {
        assert.ok(i < 100);
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      grants = undefined;
      await blocker.query('ROLLBACK');
      for (const result of await waiting) assert.equal(result.code, 'forbidden');
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    assert.equal((await pool.query('SELECT * FROM intelli_events')).rowCount, 0);
    config = binding;
    grants = both;
    const receipt = await api('actions/record_progress', measurement);
    assert.deepEqual(await api('income?year=2025&currency=USD&day=2026-01-05'), income);
    assert.equal(receipt.status, 'recorded');
    assert.deepEqual(await record(), receipt);
    assert.equal((await record({ requestId: 'conflict' })).code, 'version_conflict');
    grants = { clientId: client.id, proposal };
    assert.deepEqual(await names(), [...views, 'propose_change']);
    assert.equal((await record()).code, 'forbidden');
    const areaPending = await suggestArea();
    assert.equal(areaPending.status, 'pending');
    assert.equal(areaPending.version, 0);
    assert.deepEqual(await suggestArea(), areaPending);
    assert.deepEqual((await invoke('get_goals', {})).pending, []);
    const workspaceHistory = await invoke('get_today', { workspace: 'history' });
    assert.equal(workspaceHistory.items[0].grant, proposal.id);
    assert.deepEqual(workspaceHistory.items[0].change, areaSuggestion.change);
    const pending = await api('actions/propose_change', suggestion);
    assert.equal(pending.status, 'pending');
    assert.deepEqual(await propose(), pending);
    assert.equal((await invoke('get_goals', { goalId: 'income' })).pending.length, 1);
    assert.equal((await invoke('get_decisions', { goalId: 'income' })).items[0].grant, proposal.id);
    grants = {
      ...both,
      report: { ...report, id: 'replacement' },
      proposal: { ...proposal, id: 'replacement' },
    };
    assert.equal((await record()).code, 'forbidden');
    assert.equal((await propose()).code, 'forbidden');
    assert.equal((await suggestArea()).code, 'forbidden');
    assert.equal((await api('actions/record_progress', measurement)).code, 'forbidden');
    assert.equal((await api('actions/propose_change', suggestion)).code, 'forbidden');
    grants = { ...both, report: { ...report, expiresAt: expired } };
    assert.deepEqual(await names(), [...views, 'propose_change']);
    grants = { ...both, proposal: { ...proposal, expiresAt: expired } };
    assert.deepEqual(await names(), [...views, 'record_progress']);
    assert.equal((await suggestArea()).code, 'forbidden');
    grants = { clientId: client.id, report };
    assert.equal((await suggestArea()).code, 'forbidden');
    for (grants of [
      undefined,
      { ...both, clientId: 'composio-other' },
      { ...both, reviewer: true },
      { ...both, report: { ...report, expiresAt: expired }, proposal: { ...proposal, expiresAt: expired } },
    ]) {
      assert.deepEqual(await names(), views);
      assert.equal((await record()).code, 'forbidden');
      assert.equal((await propose()).code, 'forbidden');
      assert.equal((await suggestArea()).code, 'forbidden');
      assert.deepEqual(await invoke('get_today', { workspace: 'history' }), workspaceHistory);
      assert.equal((await invoke('get_goals', { goalId: 'income' })).items[0].version, 6);
    }
    grants = both;
    const disabled = remote(
      reader,
      null,
      () => binding,
      () => both, true
    );
    disabled.listen(0, '127.0.0.1');
    await once(disabled, 'listening');
    const original = base;
    try {
      base = 'http://127.0.0.1:' + (disabled.address() as AddressInfo).port;
      assert.deepEqual(await names(), views);
      assert.deepEqual((await api('capabilities')).tools, views);
      assert.equal((await api('actions/record_progress', measurement)).code, 'forbidden');
      assert.equal((await suggestArea()).code, 'forbidden');
      assert.deepEqual(await invoke('get_today', { workspace: 'history' }), workspaceHistory);
    } finally {
      base = original;
      disabled.close();
    }
    await writer.end();
    assert.equal((await suggestArea()).code, 'unavailable');
    assert.equal((await record()).code, 'unavailable');
    assert.equal((await invoke('get_goals', { goalId: 'income' })).items[0].version, 6);
    config = undefined;
    assert.equal((await send()).status, 401);
    const events = (await pool.query('SELECT data FROM intelli_events ORDER BY seq')).rows;
    assert.deepEqual(
      events.map(({ data }) => [data.client, data.grant, data.status]),
      [
        [client.id, report.id, 'recorded'],
        [client.id, proposal.id, 'pending'],
        [client.id, proposal.id, 'pending'],
      ]
    );
    assert.ok(!JSON.stringify(events).includes(token));
    assert.equal(
      (await pool.query("SELECT 1 FROM intelli_records WHERE payload->>'client'=$1", [client.id])).rowCount,
      1
    );
    console.log(
      'Combined MCP role separation, read fallback, authorization, lock race, replay, expiry, audit and revocation passed'
    );
  } finally {
    server.close();
    await reader.end();
    if (!writer.ended) await writer.end();
  }
});
