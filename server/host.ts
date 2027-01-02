// Public Compose entry point. No proxy headers, private gateways or host configuration files.
import { createServer, request, type ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { codes, actions, queries, Problem, type Action, type Principal, type View } from './contracts.ts';
import { migrate } from './db.ts';
import { hostPool } from './host-db.ts';
import { accessManager, initializeAccess } from './host-access.ts';
import { verifyPersonalRole, verifyRole } from './remote.ts';
import { libraryApi } from './library-api.ts';
import { databaseReader, verifyWebRole } from './library-database.ts';
import { mcp, mcpBody, json } from './mcp.ts';
import {serveAttachment} from './attachment-http.ts';
import { read } from './queries.ts';
import { write } from './actions.ts';

import { readProvider, flowCookie } from './host-oidc.ts';

const port = process.env.INTELLI_PORT ?? '3000';
const configured = process.env.INTELLI_ORIGIN;
if (configured && (new URL(configured).origin !== configured || new URL(configured).protocol !== 'https:'))
  throw Error('INTELLI_ORIGIN must be an HTTPS origin without a path');
const provider = readProvider(configured);
const origins = configured ? [configured] : ['http://localhost:' + port, 'http://127.0.0.1:' + port];
const studio = hostPool('studio_app', 'studio'),
  workspace = hostPool('studio_reader', 'studio');
const web = hostPool('intelli_personal_web'),
  grants = hostPool('studio_app');
const reader = hostPool('intelli_personal_read'),
  writer = hostPool('intelli_personal_append');
await migrate(studio);
await initializeAccess(studio);
await Promise.all([
  verifyRole(workspace, false),
  verifyWebRole(web),
  verifyPersonalRole(reader, false),
  verifyPersonalRole(writer, true),
]);
const account = accessManager(studio, grants, !!configured);
process.umask(0o077);
const socket = '/tmp/reader-' + process.pid + '.sock';
const library = libraryApi(databaseReader(web)).listen(socket);
await once(library, 'listening');

function asset(res: ServerResponse, name: string) {
  const ext = name.split('.').at(-1)!;
  const mime: Record<string, string> = {
    html: 'text/html',
    css: 'text/css',
    js: 'text/javascript',
    woff2: 'font/woff2',
  };
  const bytes = readFileSync(new URL('../dist/goals/' + name, import.meta.url));
  res.writeHead(200, { 'Content-Type': mime[ext] });
  res.end(ext === 'html' ? bytes.toString().replace('<body>', '<body data-hosted="true">') : bytes);
}

function proxy(res: ServerResponse, path: string) {
  const upstream = request({ socketPath: socket, path, method: 'GET', agent: false }, (response) => {
    for (const name of ['content-type', 'content-disposition']) {
      const value = response.headers[name];
      if (value) res.setHeader(name, value);
    }
    res.statusCode = response.statusCode ?? 503;
    response.on('error', () => res.destroy());
    response.pipe(res);
  });
  upstream.setTimeout(15000, () => upstream.destroy());
  upstream.on('error', () => {
    if (res.headersSent) res.destroy();
    else {
      res.statusCode = 503;
      res.end();
    }
  });
  res.once('close', () => upstream.destroy());
  upstream.end();
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const send = (status: number, data: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  try {
    const get = req.method === 'GET',
      post = req.method === 'POST';
    if (get && req.url === '/health') {
      await studio.query('SELECT 1');
      return send(200, { ok: true });
    }
    const origin = origins.find((value) => new URL(value).host === req.headers.host);
    if (!origin || !req.url?.startsWith('/') || req.url.startsWith('//')) throw new Problem('forbidden');
    const url = new URL(req.url, origin);
    if (url.origin !== origin) throw new Problem('forbidden');
    const path = url.pathname;
    if (path === '/mcp') {
      if (req.headers.origin !== undefined || url.search) throw new Problem('forbidden');
      const who = await account.agent(req);
      if (!post) {
        res.writeHead(405, { Allow: 'POST' });
        res.end();
        return;
      }
      return await mcp(
        workspace,
        () => who,
        req,
        res,
        await mcpBody(req, true),
        null,
        true,
        { reader, writer },
        origin,
        grants,
      );
    }
    if (
      (post && req.headers.origin !== origin) ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (!get && !post) ||
      req.headers.authorization
    )
      throw new Problem('forbidden');
    if (
      get &&
      ['/account.css', '/account.js', '/fonts/fira-code.woff2', '/fonts/plus-jakarta-sans.woff2'].includes(
        path,
      )
    )
      return asset(res, path.slice(1));
    const state = await account.state(req);
    if (get && path === '/auth/state')
      return send(200, { state, oidc: state === 'login' ? provider?.label : undefined });
    if (post && path === '/auth/oidc/start' && provider && state === 'login') {
      const { url: target, cookie } = await provider.start(await json(req));
      res.setHeader('Set-Cookie', cookie);
      return send(200, { url: target });
    }
    if (get && path === '/auth/oidc/callback' && provider) {
      let destination = '/?signin=failed';
      try {
        const target = await provider.finish(url, req.headers.cookie ?? '');
        await account.signInOwner(res);
        destination = target;
      } catch {
        // Never reflect provider errors, codes or callback parameters.
      }
      res.appendHeader('Set-Cookie', flowCookie + '=; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
      res.writeHead(303, { Location: destination });
      res.end();
      return;
    }
    if (post && (path === '/auth/setup' || path === '/auth/login')) {
      if (path === '/auth/setup' && configured) throw new Problem('forbidden');
      if (!(await account.login(res, await json(req), path === '/auth/setup')))
        return send(429, { code: 'slow_down' });
      return send(200, { ok: true });
    }
    const pages = ['/', '/knowledge', '/knowledge/', '/settings', '/workspace', '/goals'];
    if (get && pages.includes(path) && (state !== 'active' || path === '/settings'))
      return asset(res, 'account.html');
    if (state !== 'active') throw new Problem('unauthorized');
    if (path.startsWith('/attachments/'))
      return await serveAttachment(grants,req,res,url,()=>account.state(req));
    if (post && path === '/auth/logout') {
      await account.logout(req, res);
      return send(200, { ok: true });
    }
    if (path === '/auth/tokens') {
      if (get) return send(200, await account.list());
      return send(201, await account.issue(await json(req)));
    }
    if (post && path === '/auth/revoke') {
      await account.revoke(await json(req));
      return send(200, { ok: true });
    }
    if (get && path === '/') {
      res.writeHead(302, { Location: '/knowledge/' });
      res.end();
      return;
    }
    if (get && ['/knowledge', '/knowledge/'].includes(path)) return asset(res, 'library.html');
    if (get && ['/goals', '/workspace'].includes(path)) return asset(res, 'index.html');
    if (get && ['/goals.css', '/goals.js'].includes(path)) return asset(res, path.slice(1));
    if (get && path.startsWith('/knowledge/')) {
      const file = path.slice('/knowledge/'.length);
      if (
        ['library.css', 'library.js', 'fonts/fira-code.woff2', 'fonts/plus-jakarta-sans.woff2'].includes(file)
      )
        return asset(res, file);
      if (/^(list|(note|download)\/[a-f0-9-]{36,64})$/.test(file)) return proxy(res, '/' + file + url.search);
    }
    const owner: Principal = { owner: 'studio', client: { id: 'reviewer', reviewer: true, token: 'owner' } };
    const [, api, resource, name, ...rest] = path.split('/');
    if (api === 'api' && !rest.length) {
      if (get && !name && Object.hasOwn(queries, resource)) {
        const params: Record<string, unknown> = Object.create(null);
        for (const [k, v] of url.searchParams) {
          if (Object.hasOwn(params, k)) throw new Problem('invalid_input');
          params[k] =
            k === 'unassigned' && v === 'true' ? true : k === 'year' || k === 'limit' ? Number(v) : v;
        }
        return send(200, await read(studio, owner, resource as View, params));
      }
      if (post && resource === 'actions' && name && Object.hasOwn(actions, name))
        return send(200, await write(studio, () => owner, name as Action, await json(req)));
    }
    throw new Problem('not_found');
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    const code = error instanceof Problem ? error.code : 'unavailable';
    if (code === 'unauthorized' && req.url === '/mcp') res.setHeader('WWW-Authenticate', 'Bearer');
    send(codes[code], { code });
  }
});
server.listen(3000, '0.0.0.0');
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => {
    server.close(() =>
      library.close(
        () => void Promise.all([studio, workspace, web, grants, reader, writer].map((pool) => pool.end())),
      ),
    );
  });
