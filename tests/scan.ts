import assert from 'node:assert/strict';
import { RE2JS } from 're2js';
import { markdown, type Note } from '../server/markdown.ts';
import { expression, hybrid, searchInput } from '../server/retrieval.ts';
import { positions } from '../scripts/recall-run.ts';

const model = { version: 'test', dimensions: 1, encode: async () => [1] };
const notes: Note[] = [
  '---\ntitle: Port\naliases: [Ship, Route]\n---\n# Departure\n\nCrew assignment',
  'Ship shipping.\n\n# Port\n\nRoute A+B [12] \\E $ ^ . (x) ? * | {n}',
  'Kiosk ſhip Café 🚢 port\n\nİstanbul ship\n\n# SHIPPING\n\nKiosk',
  '---\ntitle: Ship\n---\n',
].map((raw, i) => {
  const path = 'wiki/' + i + '.md';
  return { id: path, path, revision: '1', version: 1, recorded: '2026-01-01', document: markdown(path, raw) };
});
const vectors = new Map<string, number[]>();
for (const note of notes) for (const p of note.document.passages) vectors.set(p.fingerprint, [0]);

// An explicit, escaped pattern always takes the RE2 path. Compare complete ordered hits.
for (const query of ['SHIP', 'port', 'Route', 'Kiosk', 'i', 'café', '🚢', 'missing', 'A+B', '[12]', '\\E', '$', '^', '.', '(x)', '?', '*', '|', '{n}']) {
  const input = searchInput.parse({ query, context: 'nearby' });
  const actual = await hybrid(notes, input, model, vectors);
  assert.equal(actual.status, 'complete');
  assert.deepEqual(actual, await hybrid(notes, { ...input, pattern: RE2JS.quote(query) }, model, vectors));
}
const input = searchInput.parse({ query: 'ship', context: 'nearby' });
const custom = expression({ query: 'port' });
assert.deepEqual(await hybrid(notes, input, model, vectors, custom),
  await hybrid(notes, { ...input, pattern: 'port' }, model, vectors));
const broken = expression({ query: 'ship', pattern: 'sh.p' });
broken.matcher = () => { throw Error('private sentinel'); };
for (const [reason, result] of [
  ['regex_byte_limit', await hybrid(notes, input, model, vectors, undefined, { bytes: 70, ms: 500 })],
  ['regex_deadline', await hybrid(notes, input, model, vectors, undefined, { bytes: 10000, ms: 0 })],
  ['regex_scan_error', await hybrid(notes, input, model, vectors, broken)],
] as const) {
  assert.equal(result.regexFailure, reason);
  assert.equal(result.status, 'degraded');
  assert.deepEqual(result.branches, { semantic: 'ok', regex: 'scan_unavailable' });
  assert.deepEqual(result.items, []);
  assert.throws(() => positions(notes, result, 'wiki'));
  assert(!JSON.stringify(result).includes('sentinel'));
}
console.log('Literal scan parity, budget failures and scoring rejection passed.');
