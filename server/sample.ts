import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

// Load the complete approved release before listening. No request can select a
// filesystem path or fall through to the reviewer, even with a valid API key.
export function sample(directory: string) {
  const assets = new Map<string, Buffer>();
  for (const name of ['index.html', 'today.html', 'review.html', 'filing-desk.html', 'version.txt']) {
    const bytes = readFileSync(join(directory, name));
    if (!bytes.length) throw Error('Empty sample asset: ' + name);
    assets.set('/' + name, bytes);
  }
  return createServer((req, res) => {
    const path = req.url!.split('?', 1)[0];
    const body = assets.get(path === '/' ? '/index.html' : path);
    if (!body) return void res.writeHead(404).end();
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return void res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    res.writeHead(200, {
      'Content-Type': path === '/version.txt' ? 'text/plain; charset=utf-8' : 'text/html; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}
