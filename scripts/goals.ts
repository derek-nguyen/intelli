import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

const pages = ['goals', 'knowledge'];
if (!process.argv.includes('--studio-only')) pages.push('library');
for (const page of pages) {
  await build({
    configFile: false,
    envDir: false,
    logLevel: 'warn',
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: 'dist/goals',
      emptyOutDir: page === 'goals',
      lib: { entry: `src/ui/${page}/${page}-entry.tsx`, name: 'Intelli', formats: ['iife'], fileName: () => page + '.js' },
    },
  });
  writeFileSync(
    'dist/goals/' + page + '.css',
    ['design-system', `ui/${page}/${page}`].map((name) => readFileSync('src/' + name + '.css', 'utf8')).join('\n')
  );
  const title = page === 'goals' ? 'Goals' : 'Knowledge Base';
  writeFileSync(
    'dist/goals/' + (page === 'goals' ? 'index' : page) + '.html',
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Intelli</title><link rel="stylesheet" href="/${page}.css"></head>
<body><div id="root"></div><script src="/${page}.js"></script></body></html>`
  );
}
