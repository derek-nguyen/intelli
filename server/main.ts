import { createServer, type IncomingMessage } from 'node:http';
import { readFileSync } from 'node:fs';
import type pg from 'pg';
import { z } from 'zod';
import {
  actions,
  codes,
  parse,
  Problem,
  queries,
  workspaceEnabled,
  type Access,
  type Action,
  type View,
} from './contracts.ts';
import { database, configuration } from './db.ts';
import { read } from './queries.ts';
import { write } from './actions.ts';
import { mcp, protocol } from './mcp.ts';
import { sample } from './sample.ts';
import { knowledge } from './knowledge.ts';

async function json(req: IncomingMessage) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new Problem('invalid_input');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 32768) throw new Problem('too_large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString()) as unknown;
  } catch {
    throw new Problem('invalid_input');
  }
}

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/goals.js', ['goals.js', 'text/javascript']],
  ['/goals.css', ['goals.css', 'text/css']],
]);
const rpc = z.object({
  jsonrpc: z.literal('2.0'),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

export async function mcpBody(req: IncomingMessage) {
  const body = await json(req);
  const message = parse(rpc, body);
  const requested = req.headers['mcp-protocol-version'];
  if (
    (requested && requested !== protocol) ||
    (message.method === 'initialize' && message.params?.protocolVersion !== protocol)
  )
    throw new Problem('invalid_input');
  return body;
}

export function app(pool: pg.Pool, load: () => Access = configuration) {
  load();
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const send = (status: number, result: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    };
    try {
      const host = '127.0.0.1:' + req.socket.localPort;
      if (
        req.headers.host !== host ||
        (req.headers.origin !== undefined && req.headers.origin !== 'http://' + host) ||
        (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))
      )
        throw new Problem('forbidden');
      const url = new URL(req.url!, 'http://' + host);
      if (url.host !== host) throw new Problem('forbidden');
      const asset = files.get(url.pathname);
      if (asset && req.method === 'GET') {
        const data = readFileSync(new URL('../dist/goals/' + asset[0], import.meta.url));
        res.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8' });
        res.end(
          url.pathname === '/' && !workspaceEnabled()
            ? data.toString().replace('<body>', '<body data-workspace="off">')
            : data
        );
        return;
      }
      const current = () => {
        const { owner, clients } = load();
        const client = clients.find((c) => req.headers.authorization === 'Bearer ' + c.token);
        if (!client) throw new Problem('unauthorized');
        return { owner, client };
      };
      const who = current();
      const path = url.pathname;
      if (path === '/mcp') {
        if (req.method !== 'POST') {
          res.writeHead(405, { Allow: 'POST' });
          res.end();
          return;
        }
        const body = await mcpBody(req);
        await mcp(pool, current, req, res, body);
        return;
      }
      const [, api, resource, name, ...rest] = path.split('/');
      if (api !== 'api' || rest.length) throw new Problem('not_found');
      const notes = resource === 'notes' || (resource === 'note-changes' && name);
      if (req.method === 'GET' && (notes || (!name && Object.hasOwn(queries, resource)))) {
        const input: Record<string, unknown> = Object.create(null);
        for (const [key, value] of url.searchParams) {
          if (Object.hasOwn(input, key)) throw new Problem('invalid_input');
          if (key === 'unassigned' && value === 'true') input[key] = true;
          else input[key] = key === 'year' || key === 'limit' ? Number(value) : value;
        }
        if (notes) {
          if (name && Object.hasOwn(input, 'id')) throw new Problem('invalid_input');
          if (name) input.id = name;
          send(
            200,
            await knowledge(
              pool,
              pool,
              current,
              resource === 'note-changes' ? 'get_note_change' : name ? 'get_note' : 'search_notes',
              input
            )
          );
          return;
        }
        send(200, await read(pool, who, resource as View, input));
        return;
      }
      if (req.method === 'POST' && resource === 'actions' && name === 'save_notes' && !url.search) {
        send(200, await knowledge(pool, pool, current, 'save_notes', await json(req)));
        return;
      }
      if (req.method === 'POST' && resource === 'actions' && Object.hasOwn(actions, name) && !url.search) {
        send(200, await write(pool, current, name as Action, await json(req)));
        return;
      }
      throw new Problem('not_found');
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      const code = error instanceof Problem ? error.code : 'unavailable';
      send(codes[code], { code });
    }
  });
  return server;
}
if (import.meta.main) {
  const pool = database();
  const port = Number(process.env.INTELLI_PORT ?? 4310);
  const server = app(pool);
  const schema = await pool.query('SELECT 1 FROM intelli_migrations WHERE version=1');
  if (!schema.rowCount) throw Error('Run npm run db -- migrate before starting Intelli.');
  const site = process.env.INTELLI_SERVE_SAMPLE === '1' ? sample('/site') : undefined;
  const stopPublisher =
    !site && process.env.INTELLI_KB_CONFIG
      ? (await import('./knowledge-cli.ts')).startPublisher(pool)
      : undefined;
  site?.listen(8080, '0.0.0.0');
  server.listen(port, '127.0.0.1', () => {
    const address = server.address();
    if (address && typeof address !== 'string') console.log('Intelli · http://127.0.0.1:' + address.port);
  });
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      stopPublisher?.();
      site?.close();
      server.close(() => void pool.end());
    });
}
