// Synthetic scanner benchmark. No vault, database, model files or live evaluator.
import assert from 'node:assert/strict';
import { markdown, type Note } from '../server/markdown.ts';
import { hybrid, searchInput } from '../server/retrieval.ts';

const samples = Number(process.argv[2] ?? 12);
assert(Number.isInteger(samples) && samples >= 1 && samples <= 100);
const model = { version: 'synthetic', dimensions: 1, encode: async () => [1] };
const prose = 'The port receives shipments every Wednesday. '.repeat(25);
const query = 'shipping window for next year';
const workloads = [
  { name: 'small', hits: 0, count: 100, body: prose },
  { name: 'short passages', hits: 0, count: 2000, body: Array(8).fill(prose.slice(0, 95)).join('\n\n') },
  { name: 'long miss', hits: 0, count: 8000, body: prose },
  { name: 'late hit', hits: 100, count: 8000, body: prose + ' Shipping WINDOW for next year.' },
  { name: 'mixed', hits: 100, count: 8000, body: prose, mixed: true },
  { name: 'multilingual miss', hits: 0, count: 8000, body: 'Café 港 🚢 ' + prose },
  { name: 'unicode', hits: 100, count: 1000, body: 'Café 港 🚢 ' + prose, query: 'CAFÉ' },
  { name: 'explicit pattern', hits: 100, count: 1000, body: prose, pattern: 'ship(ment|per)s?' },
];
for (const w of workloads) {
  const input = searchInput.parse({ query: w.query ?? query, pattern: w.pattern, scope: 'all', context: 'nearby' });
  const docs = Array.from({ length: w.mixed ? 256 : 1 }, (_, i) => {
    const body = w.mixed && i % 5 === 0 ? 'Résumé 🚢 ' + w.body : w.body;
    const suffix = w.mixed && i % 7 === 0 ? ' ' + query : '';
    return markdown('wiki/Port.md', '# Shipping ' + i + '\n\n' + body + suffix);
  });
  const notes: Note[] = Array.from({ length: w.count }, (_, i) => ({
    id: String(i), path: 'wiki/' + i + '.md', revision: 'a'.repeat(40), version: 1, recorded: '2026-01-01',
    document: docs[i % docs.length],
  }));
  // Zero similarity to the query so all hits must come from the scanner.
  const vectors = new Map<string, number[]>();
  for (const d of docs) for (const p of d.passages) vectors.set(p.fingerprint, [0]);
  const bytes = notes.reduce((total, { document: d }) => total + Buffer.byteLength(d.title) +
    d.passages.reduce((n, p) => n + Buffer.byteLength(p.heading) + Buffer.byteLength(p.text), 0), 0);
  const times: number[] = [];
  let incomplete = 0;
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    const result = await hybrid(notes, input, model, vectors);
    times.push(performance.now() - start);
    assert.equal(result.branches.semantic, 'ok');
    if (result.status !== 'complete') {
      assert.equal(result.branches.regex, 'scan_unavailable');
      incomplete++;
      assert.equal(result.items.length, 0);
    } else {
      assert.equal(result.items.length, w.hits);
    }
  }
  times.sort((a, b) => a - b);
  const percentile = (p: number) => Number(times[Math.ceil(p * samples) - 1].toFixed(1));
  console.log(JSON.stringify({ name: w.name, bytes, samples, incomplete, p50_ms: percentile(.5), p95_ms: percentile(.95) }));
}
