import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

await build({
  configFile: false,
  envDir: false,
  logLevel: 'warn',
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist/goals',
    emptyOutDir: true,
    lib: { entry: 'src/ui/goals-entry.tsx', name: 'IntelliGoals', formats: ['iife'], fileName: () => 'goals.js' },
  },
});
writeFileSync(
  'dist/goals/goals.css',
  ['design-system', 'goals'].map((name) => readFileSync('src/' + name + '.css', 'utf8')).join('\n')
);
writeFileSync(
  'dist/goals/index.html',
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Goals · Intelli</title><link rel="stylesheet" href="/goals.css"></head>
<body><div id="root"></div><script src="/goals.js"></script></body></html>`
);
