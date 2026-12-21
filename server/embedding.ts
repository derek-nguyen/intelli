import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { Tokenizer } from '@huggingface/tokenizers';
import type { Tensor } from 'onnxruntime-web';

export const modelRevision = '751bff37182d3f1213fa05d7196b954e230abad9';
export const files = {
  'model_quantized.onnx': 'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1',
  'tokenizer.json': 'da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0',
  'tokenizer_config.json': '9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3',
};
export const digest = (text: string | Uint8Array) => createHash('sha256').update(text).digest('hex');
export interface Encoder {
  version: string;
  dimensions: number;
  encode: (text: string) => Promise<number[]>;
}

// All inference inputs come from pinned local files. Nothing resolves a model name over HTTP.
async function load(directory: string) {
  const ort = await import('onnxruntime-web');
  ort.env.wasm.numThreads = 1;
  const [model, words, settings] = await Promise.all(
    Object.entries(files).map(async ([file, hash]) => {
      const data = await readFile(join(directory, file));
      if (digest(data) !== hash) throw Error('Unexpected model file');
      return data;
    })
  );
  const tokenizer = new Tokenizer(JSON.parse(words.toString()), JSON.parse(settings.toString()));
  const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
  return { ort, tokenizer, session };
}
export function localEncoder(directory: string): Encoder {
  let loaded: ReturnType<typeof load> | undefined;
  const dimensions = 384;
  return {
    dimensions,
    version: 'MiniLM-L6-v2:' + modelRevision + ':mean-v1',
    async encode(text: string) {
      if (!directory) throw Error('Local encoder disabled');
      const { ort, tokenizer, session } = await (loaded ??= load(directory).catch((e) => {
        loaded = undefined;
        throw e;
      }));
      const tokens = tokenizer.encode(text).ids;
      const vector = new Array<number>(dimensions).fill(0);
      // Keep both special tokens for each window, including long unbroken paragraphs.
      for (let start = 1; start < tokens.length - 1; start += 254) {
        const ids = [
          tokens[0],
          ...tokens.slice(start, Math.min(start + 254, tokens.length - 1)),
          tokens.at(-1)!,
        ];
        const feeds: Record<string, Tensor> = {};
        for (const key of session.inputNames) {
          const input = key === 'input_ids' ? ids : ids.map(() => (key === 'attention_mask' ? 1 : 0));
          feeds[key] = new ort.Tensor('int64', BigInt64Array.from(input, BigInt), [1, ids.length]);
        }
        const out = await session.run(feeds);
        const hidden = out.last_hidden_state.data as Float32Array;
        if (hidden.length !== ids.length * dimensions) throw Error('Unexpected embedding dimensions');
        for (let i = 0; i < hidden.length; i++) vector[i % dimensions] += hidden[i];
      }
      const norm = Math.hypot(...vector);
      if (!norm) throw Error('Invalid embedding');
      return vector.map((n) => n / norm);
    },
  };
}
export const encoder = localEncoder(process.env.INTELLI_KB_MODEL ?? '');
