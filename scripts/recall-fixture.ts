// Run only from a trusted, pinned checkout. No answer key is needed here.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, openSync, closeSync, writeSync } from 'node:fs';
import { encoder } from '../server/embedding.ts';
import { markdown, resolveLinks, type Note } from '../server/markdown.ts';

const [action, index] = process.argv.slice(2);
if (action === 'prepare') {
  const { revision, files } = JSON.parse(readFileSync('/work/documents.json', 'utf8')) as {
    revision: string;
    files: [string, string][];
  };
  const notes: Note[] = files.map(([path, raw]) => ({
    path,
    id: path,
    revision,
    version: 1,
    recorded: '2026-12-23',
    document: markdown(path, raw),
  }));
  resolveLinks(notes, new Set(notes.map((n) => n.path)));
  const texts = new Map<string, string>();
  for (const { document } of notes)
    for (const p of document.passages) texts.set(p.fingerprint, p.text || document.title);
  writeFileSync('/work/notes.json', JSON.stringify(notes));
  writeFileSync('/work/texts.json', JSON.stringify([...texts]));
  writeFileSync('/work/keys.json', JSON.stringify([...texts.keys()]));
} else {
  const shard = Number(index);
  assert(action === 'encode' && [0, 1, 2].includes(shard));
  const entries: [string, string][] = JSON.parse(readFileSync('/work/texts.json', 'utf8'));
  const fd = openSync('/work/vector' + shard, 'wx');
  try {
    for (let i = shard; i < entries.length; i += 3) {
      const data = Buffer.from(new Float32Array(await encoder.encode(entries[i][1])).buffer);
      assert.equal(writeSync(fd, data), data.byteLength);
    }
  } finally {
    closeSync(fd);
  }
}
