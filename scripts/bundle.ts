// A classic script per workspace keeps both HTML files usable over file://.
import { build } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const catalog = process.argv[2];
const bundles: Record<string, string> = {};
for (const [page, entry] of Object.entries({
  today: 'src/ui/today/today-entry.tsx', review: 'src/ui/review/review-entry.tsx',
  filing: 'src/ui/filing/filing-entry.tsx', storage: 'src/ui/filing/storage.ts', guide: 'src/guide.ts',
})) {
  const result = await build({
    root,
    configFile: false,
    resolve: { alias: { './sample-catalog.ts': catalog } },
    envDir: false,
    logLevel: 'warn',
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      write: false,
      lib: { entry, name: 'Intelli', formats: ['iife'] },
    },
  });
  if (!Array.isArray(result) || result.length !== 1) throw Error('Expected one output for ' + page);
  const [{output}] = result;
  const [chunk] = output;
  if (output.length !== 1 || chunk.type !== 'chunk' || chunk.imports.length || chunk.dynamicImports.length) {
    throw Error(page + ' must be a self-contained script');
  }
  bundles[page] = chunk.code;
}
process.stdout.write(JSON.stringify(bundles));
