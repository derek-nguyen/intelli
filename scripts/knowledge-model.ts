import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { digest, files, modelRevision } from '../server/embedding.ts';

const dir = process.argv[2] ?? 'dist/test-model';
await mkdir(dir, { recursive: true, mode: 0o700 });
for (const [file, hash] of Object.entries(files)) {
  const path = file.endsWith('.onnx') ? 'onnx/' + file : file;
  const response = await fetch(
    'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/' + modelRevision + '/' + path
  );
  if (!response.ok) throw Error('Model download failed: ' + response.status);
  const data = new Uint8Array(await response.arrayBuffer());
  if (digest(data) !== hash) throw Error('Model integrity check failed');
  await writeFile(join(dir, file), data);
}
