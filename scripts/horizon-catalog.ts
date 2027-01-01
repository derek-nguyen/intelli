// Emit the reviewed Horizon catalog from synthetic grants, without a running database.
import assert from 'node:assert/strict';
import type pg from 'pg';
import { remote } from '../server/remote.ts';
import { wire } from '../tests/reviewed/wire.ts';

const names = [
  'get_goals', 'get_today', 'get_evidence', 'get_decisions', 'get_opportunities', 'get_income',
  'propose_change', 'record_progress', 'search_notes', 'get_note', 'get_note_change', 'save_notes',
];
const expiresAt = '2099-01-01T00:00:00Z';
const client = { id: 'composio-fixture', token: 'a'.repeat(64), expiresAt };
const binding = () => ({ clients: [client], owner: 'studio', enabled: true, audience: 'intelli-mcp' });
const grants = () => ({
  clientId: client.id, knowledge: 'fixture', proposal: { id: 'proposal', expiresAt },
  report: { id: 'report', expiresAt, goalId: 'income', metricId: 'ownership-income', unit: 'USD', period: '2025' },
});
const pool = {
  async query(sql: string) {
    assert.match(sql, /FROM kb_grants/);
    return { rows: ['read', 'capture', 'revise'].map(capability => ({ capability, grant_id: capability })) };
  },
} as unknown as pg.Pool;
async function catalog(workspace: boolean, personal = false) {
  process.env.INTELLI_WORKSPACE = workspace ? '1' : '0';
  const test = await wire(remote(pool, pool, binding,
    personal ? ()=>({...grants(),knowledge:'personal',personal:true}) : grants, true,
    personal ? {reader:pool,writer:pool} : undefined));
  try {
    const c = await test.client('Bearer ' + client.token);
    try {
      const { tools } = await c.listTools();
      const selected = tools.filter(t => names.includes(t.name));
      assert.deepEqual(selected.map(t => t.name), names);
      return Object.fromEntries(selected.map(({ name, ...schema }) => [name, schema]));
    } finally {
      await c.close();
    }
  } finally {
    await test.close();
  }
}
const standard = await catalog(true);
const legacy = Object.fromEntries(Object.entries(await catalog(false)).filter(
  ([name, tool]) => JSON.stringify(tool) !== JSON.stringify(standard[name])
));
const direct = await catalog(true,true);
const personal = {save_notes:direct.save_notes,search_notes:direct.search_notes,get_note:direct.get_note};
console.log(JSON.stringify({ standard, legacy, personal }, null, 2));
