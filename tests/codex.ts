import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { access, queries, receipt } from '../server/contracts.ts';
import { app } from '../server/main.ts';
import { isolated } from './postgres.ts';

// Use Codex's MCP client directly. No model turn, personal config or developer login is needed.
async function codex(port: number, token: string) {
  const home = await mkdtemp(join(tmpdir(), 'intelli-codex-'));
  const child = spawn(
    'codex',
    [
      'app-server',
      '-c',
      'features.apps=false',
      '-c',
      'features.plugins=false',
      '-c',
      'features.remote_plugin=false',
      '-c',
      'mcp_servers.intelli.command=' + JSON.stringify(process.execPath),
      '-c',
      'mcp_servers.intelli.args=' +
        JSON.stringify([fileURLToPath(new URL('./codex-stdio.ts', import.meta.url)), String(port)]),
      '-c',
      'mcp_servers.intelli.env_vars=["INTELLI_TEST_TOKEN"]',
    ],
    {
      cwd: home,
      env: { PATH: process.env.PATH, HOME: home, CODEX_HOME: home, INTELLI_TEST_TOKEN: token },
      timeout: 60_000,
    }
  );
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
  child.stderr.resume();
  child.stdin.on('error', () => child.kill());
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  const send = (message: object) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  // Calls are sequential. Notifications may arrive in between the request and its response.
  async function rpc(method: string, params: object) {
    send({ method, params, id: ++id });
    for (;;) {
      const line = await lines.next();
      assert(!line.done, 'Codex stopped during ' + method);
      const message = JSON.parse(line.value);
      if (message.id !== id) continue;
      assert(!message.error, method + ' failed with ' + message.error?.code);
      return message.result as unknown;
    }
  }
  async function close() {
    child.stdin.end();
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
    await closed;
    clearTimeout(timer);
    await rm(home, { recursive: true, force: true, maxRetries: 5 });
  }
  try {
    await once(child, 'spawn');
    await rpc('initialize', {
      clientInfo: { name: 'intelli-check', version: '1.0' },
      capabilities: { experimentalApi: true },
    });
    send({ method: 'initialized' });
    const result = await rpc('thread/start', {
      cwd: home,
      ephemeral: true,
      sandbox: 'read-only',
      approvalPolicy: 'never',
    });
    const threadId = z.object({ thread: z.object({ id: z.string() }) }).parse(result).thread.id;
    const rows = z.object({ data: z.array(z.object({ name: z.string(), tools: z.record(z.string(), z.unknown()) })) });
    // A thread can start before its MCP handshake finishes.
    let names: string[] = [];
    for (let attempt = 0; attempt < 40; attempt++) {
      const status = await rpc('mcpServerStatus/list', { threadId, serverName: 'intelli' });
      const server = rows.parse(status).data.find((row) => row.name === 'intelli');
      names = Object.keys(server?.tools ?? {}).sort();
      if (names.length) break;
      await delay(250);
    }
    assert(names.length, 'Codex could not discover Intelli within 10 seconds');
    return {
      close,
      names,
      async call(tool: string, args: object, error = false) {
        const response = await rpc('mcpServer/tool/call', { threadId, server: 'intelli', tool, arguments: args });
        const data = z.object({ isError: z.boolean().nullish(), structuredContent: z.unknown() }).parse(response);
        assert.equal(!!data.isError, error, tool);
        return data.structuredContent;
      },
    };
  } catch (err) {
    await close();
    throw err;
  }
}

await isolated(async (pool) => {
  const grant = {
    id: 'codex-report',
    goalId: 'income',
    metricId: 'ownership-income',
    period: '2025',
    unit: 'USD',
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  };
  const config = access.parse({
    owner: 'studio',
    clients: [
      { id: 'reviewer', reviewer: true, token: randomUUID() },
      { id: 'codex', token: randomUUID(), propose: true, report: grant },
      { id: 'reader', token: randomUUID() },
    ],
  });
  const [, writer, reader] = config.clients;
  const server = app(pool, () => config);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  const port = address.port;
  const reads = Object.keys(queries)
    .map((view) => 'get_' + view)
    .sort();
  const year = { day: '2026-01-05', year: 2025, currency: 'USD' };
  const filter = { goalId: 'income' };
  // A new report changes the computed gap, even while the accepted milestone stays fixed.
  const goal = z.object({
    items: z.tuple([
      z.object({
        version: z.number(),
        milestones: z.array(z.object({ id: z.string(), value: z.number(), label: z.string() })),
        latest: z.object({ id: z.string(), value: z.number() }).nullable(),
      }),
    ]),
  });
  try {
    const client = await codex(port, writer.token);
    try {
      assert.deepEqual(client.names, [...reads, 'propose_change', 'record_progress']);
      const before = goal.parse(await client.call('get_goals', filter)).items[0];
      const verified = await client.call('get_income', year);
      z.object({ items: z.tuple([z.object({ total: z.literal(110000), business: z.literal(78000) })]) }).parse(
        verified
      );
      const metric = { ...filter, metricId: grant.metricId, unit: grant.unit };
      const report = {
        ...metric,
        requestId: randomUUID(),
        expectedVersion: before.version,
        value: 78000,
        observedOn: year.day,
        period: grant.period,
        source: 'Synthetic Codex check',
      };
      const denied = { code: 'forbidden' };
      assert.deepEqual(await client.call('record_progress', { ...report, period: '2024' }, true), denied);
      const saved = receipt.parse(await client.call('record_progress', report));
      assert.equal(saved.status, 'recorded');
      assert.equal(saved.version, before.version + 1);
      assert.deepEqual(await client.call('record_progress', report), saved);
      const proposal = receipt.parse(
        await client.call('propose_change', {
          requestId: randomUUID(),
          expectedVersion: saved.version,
          reason: 'Synthetic review',
          change: { ...metric, action: 'set_milestone', tier: 'target', value: 175000 },
        })
      );
      assert.equal(proposal.status, 'pending');
      writer.report = undefined;
      assert.deepEqual(await client.call('record_progress', report, true), denied);
      const fresh = await codex(port, reader.token);
      try {
        assert.deepEqual(fresh.names, reads);
        const current = goal.parse(await fresh.call('get_goals', filter)).items[0];
        assert.deepEqual(current.latest, { id: saved.observationId, value: report.value });
        assert.equal(current.version, saved.version);
        assert.deepEqual(current.milestones, before.milestones);
        assert.deepEqual(await fresh.call('get_income', year), verified);
        const events = z.object({
          items: z.array(z.object({ client: z.string().optional(), requestId: z.string().optional() })),
        });
        const log = events.parse(await fresh.call('get_decisions', filter)).items;
        assert.deepEqual(
          log
            .filter((e) => e.client === writer.id)
            .map((e) => e.requestId)
            .sort(),
          [saved.requestId, proposal.requestId].sort()
        );
      } finally {
        await fresh.close();
      }
      console.log('Codex read, delegated report, retry, pending proposal, revocation and separate readback passed');
    } finally {
      await client.close();
    }
  } finally {
    server.close();
  }
});
