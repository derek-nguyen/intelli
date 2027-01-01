import assert from 'node:assert/strict';
import { markdown, resolveLinks, type Note } from '../server/markdown.ts';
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
// An empty note can match by title, even when the query only matches semantically.
const titleOnly = { ...notes[0], document: markdown(notes[0].path, '') };
const body = { ...notes[1], document: markdown(notes[1].path, 'Harbor inspections open on Monday.') };
const pair = [titleOnly, body];
const pairVectors = new Map<string, number[]>();
for (const n of pair) for (const p of n.document.passages) pairVectors.set(p.fingerprint, [1]);
for (const query of ['Harbor', 'sheltered port']) {
  const matches = await hybrid(pair, searchInput.parse({ query, context: 'nearby' }), model, pairVectors);
  assert.equal(matches.status, 'complete');
  assert.equal(matches.items.length, 2);
  assert.equal(matches.items.find(h => h.id === titleOnly.id)?.metadataOnly, true);
  assert.equal(matches.items.find(h => h.id === body.id)?.metadataOnly, false);
  for (const item of matches.items)
    assert.deepEqual(item.matchedBy, query === 'Harbor' ? ['semantic', 'regex'] : ['semantic']);

  const expected = matches.items.map((item) => [pair.findIndex((note) => note.id === item.id), 0]);
  assert.deepEqual(positions(pair, matches, 'wiki'), expected);

  for (const metadataOnly of [undefined, false]) {
    const broken = structuredClone(matches);
    const emptyHit = broken.items.find((item) => item.id === titleOnly.id);
    assert(emptyHit);
    if (metadataOnly === undefined) Reflect.deleteProperty(emptyHit, 'metadataOnly');
    else emptyHit.metadataOnly = metadataOnly;
    assert.throws(() => positions(pair, broken, 'wiki'));

    const bodyHits = broken.items.filter((item) => item.id === body.id);
    assert.deepEqual(positions(pair, { ...broken, items: bodyHits }, 'wiki'), [[1, 0]]);
  }
  assert.deepEqual(positions(pair, matches, 'wiki'), expected);
}

// Exercise each match method independently and together without relying on ranking order.
const methodCases = [
  { text: 'Beacon lights mark the coast.', vector: [0], methods: ['regex'] },
  { text: 'A signal guides arriving ships.', vector: [1], methods: ['semantic'] },
  { text: 'Beacon signals guide ships.', vector: [1], methods: ['regex', 'semantic'] },
];
const methodNotes: Note[] = methodCases.map(({ text }, i) => ({
  ...notes[i],
  document: markdown(notes[i].path, text),
}));
const methodVectors = new Map<string, number[]>();
for (const [i, note] of methodNotes.entries()) {
  assert.equal(note.document.passages.length, 1);
  methodVectors.set(note.document.passages[0].fingerprint, methodCases[i].vector);
}
const methodResult = await hybrid(
  methodNotes,
  searchInput.parse({ query: 'beacon', context: 'nearby' }),
  model,
  methodVectors
);
assert.equal(methodResult.items.length, 3);
for (const [i, note] of methodNotes.entries()) {
  const matches = methodResult.items.filter((item) => item.id === note.id);
  assert.equal(matches.length, 1);
  assert.deepEqual([...matches[0].matchedBy].sort(), methodCases[i].methods);
}
const expectedPositions = methodResult.items.map((item) => [
  methodNotes.findIndex((note) => note.id === item.id),
  0,
]);
assert.deepEqual(positions(methodNotes, methodResult, 'wiki'), expectedPositions);

for (const labels of [undefined, [], ['regex', 'regex'], ['semantic', 'unknown']]) {
  const broken = structuredClone(methodResult);
  const combined = broken.items.find((item) => item.id === methodNotes[2].id);
  assert(combined);
  if (labels === undefined) Reflect.deleteProperty(combined, 'matchedBy');
  else Object.assign(combined, { matchedBy: labels });
  assert.throws(() => positions(methodNotes, broken, 'wiki'));
}
assert.deepEqual(positions(methodNotes, methodResult, 'wiki'), expectedPositions);

const result = await hybrid(notes, searchInput.parse({ query: 'shipment', context: 'nearby' }), model, vectors);
assert.equal(result.status, 'complete');
const shipmentPositions = positions(notes, result, 'wiki');
assert.equal(shipmentPositions.length, 4);

// Complete overall status must not mask a failed or missing search branch.
for (const [branch, failure] of [
  ['regex', 'scan_unavailable'],
  ['semantic', 'model_or_index_unavailable'],
] as const) {
  for (const status of [failure, undefined]) {
    const broken = structuredClone(result);
    assert.equal(broken.branches[branch], 'ok');
    if (status === undefined) Reflect.deleteProperty(broken.branches, branch);
    else Object.assign(broken.branches, { [branch]: status });
    assert.equal(broken.status, 'complete');
    assert.throws(() => positions(notes, broken, 'wiki'), `${branch}: ${status ?? 'missing'}`);
  }
}
assert.deepEqual(positions(notes, result, 'wiki'), shipmentPositions);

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

const compiled: Note = {
  id: 'Dispatch',
  path: 'wiki/Dispatch.md',
  revision: '2'.repeat(40),
  version: 1,
  recorded: '2026-01-01',
  document: markdown('wiki/Dispatch.md', 'Shipment schedule: [Manifest](../sources/Manifest.md).'),
};
const source: Note = {
  id: 'Manifest',
  path: 'sources/Manifest.md',
  revision: '3'.repeat(40),
  version: 1,
  recorded: '2026-01-01',
  document: markdown('sources/Manifest.md', 'Shipment departs on Friday.'),
};
const linkedNotes = [compiled, source];
const linkedFiles = new Set(linkedNotes.map((n) => n.path));
const linkedVectors = new Map<string, number[]>();
for (const n of linkedNotes) for (const p of n.document.passages) linkedVectors.set(p.fingerprint, [1]);
const linkedQuery = searchInput.parse({ query: 'shipment', scope: 'compiled', context: 'nearby' });
const retrieveLinked = () => hybrid(linkedNotes, linkedQuery, model, linkedVectors);

resolveLinks(linkedNotes, linkedFiles);
const original = await retrieveLinked();
const originalHit = original.items.find((h) => h.id === compiled.id);
assert(originalHit);
assert.equal(originalHit.citations.length, 1);
assert.equal(originalHit.citations[0]!.id, source.id);
assert.equal(originalHit.citations[0]!.revision, source.revision);
const accepted = positions(linkedNotes, original, 'compiled');
assert.equal(accepted.length, 1);

// Keep the hit and stored link in agreement while only the target revision changes.
const originalLinks = structuredClone(compiled.document.links);
const originalCitations = structuredClone(originalHit.citations);
source.revision = '4'.repeat(40);
assert.deepEqual(compiled.document.links, originalLinks);
assert.deepEqual(originalHit.citations, originalCitations);
assert.notEqual(originalHit.citations[0]!.revision, source.revision);
assert.throws(() => positions(linkedNotes, original, 'compiled'));

resolveLinks(linkedNotes, linkedFiles);
const refreshed = await retrieveLinked();
const refreshedHit = refreshed.items.find((h) => h.id === compiled.id);
assert(refreshedHit);
assert.equal(refreshedHit.citations.length, 1);
assert.equal(refreshedHit.citations[0]!.id, source.id);
assert.equal(refreshedHit.citations[0]!.revision, source.revision);
assert.deepEqual(positions(linkedNotes, refreshed, 'compiled'), accepted);
console.log('Retrieval scoring, regressions, evidence, scope and citation checks passed.');
