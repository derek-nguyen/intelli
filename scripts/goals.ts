import { build } from 'vite';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';

for (const page of ['goals', 'knowledge']) {
  await build({
    configFile: false,
    envDir: false,
    logLevel: 'warn',
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: 'dist/goals',
      emptyOutDir: page === 'goals',
      lib: { entry: 'src/ui/' + page + '-entry.tsx', name: 'Intelli', formats: ['iife'], fileName: () => page + '.js' },
    },
  });
  writeFileSync(
    'dist/goals/' + page + '.css',
    '/*! ' + readFileSync('src/fonts/OFL.txt', 'utf8') + '*/\n' +
    ['theme', 'design-system', page].map((name) => readFileSync('src/' + name + '.css', 'utf8')).join('\n')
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
cpSync('src/fonts', 'dist/goals/fonts', { recursive: true });
