import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { digest, files, modelRevision } from '../server/embedding.ts';

export async function installModel(dir: string) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  for (const [file, hash] of Object.entries(files)) {
    const target = join(dir, file);
    const existing = await readFile(target).catch(() => null);
    if (existing && digest(existing) === hash) continue;
    const path = file.endsWith('.onnx') ? 'onnx/' + file : file;
    const response = await fetch(
      'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/' + modelRevision + '/' + path,
      { signal: AbortSignal.timeout(90000) },
    );
    if (!response.ok) throw Error('Model download failed: ' + response.status);
    const data = new Uint8Array(await response.arrayBuffer());
    if (digest(data) !== hash) throw Error('Model integrity check failed');
    await writeFile(target + '.part', data);
    await rename(target + '.part', target);
  }
}
if (import.meta.main) await installModel(process.argv[2] ?? 'dist/test-model');
