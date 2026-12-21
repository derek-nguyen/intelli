import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { remote, verifyRole } from '../server/remote.ts';
import { isolated } from './postgres.ts';
import { lock } from '../server/db.ts';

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
    () => grants
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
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
    const refused = await send({ name: 'record_progress', arguments: measurement }, viewer.token);
    assert.equal((await refused.json()).result.structuredContent.code, 'forbidden');
    assert.equal((await invoke('get_evidence', { id: 'restricted' })).code, 'not_found');
    assert.equal((await invoke('get_goals', { goalId: 'income' })).items[0].version, 5);
    for (const name of ['approve_change', 'reject_change', 'create_goal', 'set_milestone'])
      assert.equal((await invoke(name, {})).code, 'forbidden');
    for (const patch of [{ goalId: 'x' }, { metricId: 'gross' }, { unit: 'CAD' }, { period: '2024' }])
      assert.equal((await record(patch)).code, 'forbidden');
    assert.equal((await record({ client: 'reviewer' })).code, 'invalid_input');
    // Force a grant change while a valid request is queued behind the owner lock.
    const blocker = await pool.connect();
    try {
      await blocker.query('BEGIN');
      await lock(blocker, 'studio');
      const waiting = record();
      for (
        let i = 0;
        !(await pool.query("SELECT 1 FROM pg_locks WHERE locktype='advisory' AND NOT granted")).rowCount;
        i++
      ) {
        assert.ok(i < 100);
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      grants = undefined;
      await blocker.query('ROLLBACK');
      assert.equal((await waiting).code, 'forbidden');
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    assert.equal((await pool.query('SELECT * FROM intelli_events')).rowCount, 0);
    config = binding;
    grants = both;
    const receipt = await record();
    assert.equal(receipt.status, 'recorded');
    assert.deepEqual(await record(), receipt);
    assert.equal((await record({ requestId: 'conflict' })).code, 'version_conflict');
    grants = { clientId: client.id, proposal };
    assert.deepEqual(await names(), [...views, 'propose_change']);
    assert.equal((await record()).code, 'forbidden');
    const pending = await propose();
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
    grants = { ...both, report: { ...report, expiresAt: expired } };
    assert.deepEqual(await names(), [...views, 'propose_change']);
    grants = { ...both, proposal: { ...proposal, expiresAt: expired } };
    assert.deepEqual(await names(), [...views, 'record_progress']);
    for (grants of [
      undefined,
      { ...both, clientId: 'composio-other' },
      { ...both, reviewer: true },
      { ...both, report: { ...report, expiresAt: expired }, proposal: { ...proposal, expiresAt: expired } },
    ]) {
      assert.deepEqual(await names(), views);
      assert.equal((await record()).code, 'forbidden');
      assert.equal((await propose()).code, 'forbidden');
      assert.equal((await invoke('get_goals', { goalId: 'income' })).items[0].version, 6);
    }
    grants = both;
    await writer.end();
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
