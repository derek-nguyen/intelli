// Run each revision separately. Inputs contain queries but no expected answers.
// Only validated numeric positions leave this process for the independent scorer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encoder } from '../server/embedding.ts';
import type { Note } from '../server/markdown.ts';
import { hybrid, searchInput } from '../server/retrieval.ts';

type Result = Awaited<ReturnType<typeof hybrid>>;
export function positions(notes: Note[], result: Result, scope: string) {
  assert.equal(result.status, 'complete');
  assert.deepEqual(result.branches, { semantic: 'ok', regex: 'ok' });
  const indices = new Map(notes.map((n, i) => [n.id, i]));
  const seen = new Set<string>();
  return result.items.map((hit) => {
    const { matchedBy } = hit;
    assert(Array.isArray(matchedBy) && matchedBy.length > 0);
    assert.equal(new Set(matchedBy).size, matchedBy.length);
    for (const method of matchedBy) assert(method === 'regex' || method === 'semantic');
    const index = indices.get(hit.id);
    assert(index !== undefined);
    const { document: doc, path, revision } = notes[index];
    assert(path === hit.path && revision === hit.revision);
    assert(scope !== 'wiki' || path.startsWith('wiki/'));
    const area = scope === 'wiki' ? 'compiled' : scope;
    assert(area === 'all' || area === doc.scope);
    assert(area !== 'compiled' || doc.noteType !== 'generated-housekeeping');
    const pos = doc.passages.findIndex((p) => p.start === hit.start && p.end === hit.end);
    assert(pos >= 0 && !seen.has(index + ':' + pos));
    seen.add(index + ':' + pos);
    const passage = doc.passages[pos];
    assert(hit.text === passage.text && hit.heading === passage.heading);
    assert(doc.raw.slice(hit.start, hit.end) === hit.text);
    if (passage.text === '') assert.equal(hit.metadataOnly, true);
    assert.deepEqual(
      hit.citations,
      doc.links.filter((link) => link.id)
    );
    for (const link of hit.citations) {
      const target = indices.get(link.id!);
      assert(target !== undefined && notes[target].revision === link.revision);
    }
    const neighbors = doc.passages.slice(Math.max(0, pos - 2), pos).concat(doc.passages.slice(pos + 1, pos + 3));
    assert.deepEqual(
      hit.context,
      neighbors.map(({ heading, start, end, text }) => ({ heading, start, end, text }))
    );
    for (const p of neighbors) assert.equal(doc.raw.slice(p.start, p.end), p.text);
    return [index, pos];
  });
}

if (import.meta.main) {
  const read = (name: string) => readFileSync('/work/' + name);
  const notes: Note[] = JSON.parse(read('notes.json').toString());
  const wiki = notes.filter((n) => n.path.startsWith('wiki/'));
  const queries: { query: string; scope: string }[] = JSON.parse(read('queries.json').toString());
  const keys: string[] = JSON.parse(read('keys.json').toString());
  const chunks = [0, 1, 2].map((i) => read('vector' + i));
  const width = encoder.dimensions;
  assert.equal(
    chunks.reduce((n, b) => n + b.length, 0),
    keys.length * width * 4
  );
  const vectors = new Map<string, number[]>();
  keys.forEach((key, i) => {
    const chunk = chunks[i % 3];
    const values = new Float32Array(chunk.buffer, chunk.byteOffset + Math.floor(i / 3) * width * 4, width);
    vectors.set(key, Array.from(values));
  });
  await encoder.encode('model warmup');
  const modes = [{ name: 'nearby', extra: {} }];
  if ('recall' in searchInput.shape && searchInput.safeParse({ query: 'example', recall: 'expanded' }).success)
    modes.push({ name: 'expanded', extra: { recall: 'expanded' } });
  const output: Record<string, { ms: number; hits: number[][] }[]> = {};
  for (const { name, extra } of modes) {
    const rows: { ms: number; hits: number[][] }[] = [];
    output[name] = rows;
    for (const { query, scope } of queries) {
      const input = searchInput.parse({
        query,
        scope: scope === 'wiki' ? 'compiled' : scope,
        context: 'nearby',
        limit: 10,
        ...extra,
      });
      const start = performance.now();
      const result = await hybrid(scope === 'wiki' ? wiki : notes, input, encoder, vectors);
      const ms = Math.round(performance.now() - start);
      rows.push({ ms, hits: positions(notes, result, scope) });
    }
  }
  process.stdout.write(JSON.stringify(output));
}
