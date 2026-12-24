import assert from 'node:assert/strict';
import { markdown, type Note } from '../server/markdown.ts';
import { hybrid, searchInput } from '../server/retrieval.ts';
import { positions } from '../scripts/recall-run.ts';
import { compare, evaluate, grade, type Question } from '../scripts/recall-score.ts';

const notes: Note[] = ['Harbor', 'Crossing', 'Empty'].map((title, i) => {
  const path = 'wiki/' + title + '.md';
  const raw = i === 0 ? 'Shipment 🚢 leaves today.\r\n\r\nIsland orders need two more days.' : 'Another route.';
  return {
    id: title,
    path,
    revision: '1'.repeat(40),
    version: 1,
    recorded: '2026-01-01',
    document: markdown(path, raw),
  };
});
const q: Question = {
  suite: 'development',
  scope: 'wiki',
  expected: ['wiki/Harbor.md'],
  terms: ['TWO more days'],
  k: 1,
};
const hit = {
  hits: [
    [0, 0],
    [1, 0],
  ],
  ms: 12,
};
const late = {
  hits: [
    [1, 0],
    [0, 0],
  ],
  ms: 31,
};
const empty = { hits: [], ms: 8 };
const negative = { ...q, scope: 'all', suite: 'indirect', expected: [], terms: [] };
const answer = grade(notes, q, hit);
const missed = grade(notes, q, late);
assert(answer.passed && !missed.passed && missed.evidence === 2);
assert.equal(grade(notes, { ...q, terms: ['unsupported'] }, hit).passed, false);
assert(grade(notes, negative, empty).passed && !grade(notes, negative, hit).passed);
assert.throws(() =>
  grade(notes, q, {
    ...hit,
    hits: [
      [0, 0],
      [0, 0],
    ],
  })
);
assert.throws(() => grade(notes, q, { ...hit, hits: [[0, 100]] }));
const swap = compare([answer, missed], [missed, answer]);
assert.deepEqual([swap.gained, swap.lost, swap.after.mrr, swap.after.p95ms], [1, 1, 0.75, 31]);
const suite = [q, { ...q, scope: 'compiled', suite: 'fresh' }, negative];
const base = { nearby: [hit, late, empty, hit] };
const results = evaluate(notes, suite, base, { nearby: [late, hit, empty, hit] });
assert(results.regression && results.reports.nearby.development.lost === 1);
assert.equal(results.reports.nearby.native.lost, 0);
assert.equal(results.reports.nearby.validation.gained, 1);
assert.equal(results.reports.nearby.validation.after.abstained, 1);
assert(!evaluate(notes, suite, base, base).regression);
assert(evaluate(notes, suite, base, { ...base, expanded: [hit, empty, empty, hit] }).regression);
assert.throws(() => evaluate(notes, suite, base, { nearby: [hit] }));
const model = { dimensions: 1, version: 'fixture', encode: async () => [1] };
const vectors = new Map<string, number[]>();
for (const n of notes) for (const p of n.document.passages) vectors.set(p.fingerprint, [1]);
const result = await hybrid(notes, searchInput.parse({ query: 'shipment', context: 'nearby' }), model, vectors);
assert.equal(positions(notes, result, 'wiki').length, 4);
for (const change of [
  { revision: 'changed' },
  { start: 999 },
  { text: 'fabricated' },
  { context: [] },
  { citations: [{ id: 'ghost' }] },
]) {
  const broken = structuredClone(result);
  Object.assign(
    broken.items.find((h) => h.id === 'Harbor')!,
    change
  );
  assert.throws(() => positions(notes, broken, 'wiki'));
}
assert.throws(() => positions(notes, { ...result, status: 'degraded' }, 'wiki'));
assert.throws(() => positions(notes, result, 'sources'));
console.log('Retrieval scoring, regressions, evidence, scope and citation checks passed.');
