import { build } from 'vite';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';

const pages = ['goals', 'knowledge'];
if (!process.argv.includes('--studio-only')) pages.push('library', 'account');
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
    '/*! ' + readFileSync('src/fonts/OFL.txt', 'utf8') + '*/\n' +
    ['theme', 'design-system', `ui/${page}/${page}`].map((name) => readFileSync('src/' + name + '.css', 'utf8')).join('\n')
  );
  const prefix = page === 'library' ? '/knowledge/' : '/';
  const title = page === 'goals' ? 'Goals' : page === 'account' ? 'Account' : 'Knowledge Base';
  writeFileSync(
    'dist/goals/' + (page === 'goals' ? 'index' : page) + '.html',
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Intelli</title><link rel="stylesheet" href="${prefix}${page}.css"></head>
<body><div id="root"><p class="app-loading" role="status">Loading Intelli…</p></div><script src="${prefix}${page}.js"></script></body></html>`
  );
}
cpSync('src/fonts', 'dist/goals/fonts', { recursive: true });
