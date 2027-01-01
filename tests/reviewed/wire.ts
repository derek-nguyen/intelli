import { request, type Server } from 'node:http';
import { mkdtempSync, rmdirSync } from 'node:fs';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

// Each process speaks HTTP to a mode-0700 temporary directory. Never fall back to fetch.
export async function wire(server: Server) {
  const dir = mkdtempSync('/tmp/intelli-wire-'),
    socketPath = dir + '/test.sock';
  server.listen(socketPath);
  await once(server, 'listening');
  const local: typeof fetch = async (url, init) => {
    const input = new Request(url, init),
      u = new URL(input.url);
    if (u.origin !== 'http://localhost') throw Error('No external requests');
    const payload = Buffer.from(await input.arrayBuffer());
    return await new Promise<Response>((resolve, reject) => {
      const q = request(
        {
          agent: false,
          socketPath,
          path: u.pathname + u.search,
          method: input.method,
          headers: Object.fromEntries(input.headers),
        },
        (r) => {
          const chunks: Buffer[] = [];
          r.on('error', reject);
          r.on('data', (c) => chunks.push(c));
          r.on('end', () => {
            const headers = new Headers();
            for (const [k, v] of Object.entries(r.headers)) if (typeof v === 'string') headers.set(k, v);
            resolve(
              new Response(chunks.length ? Buffer.concat(chunks) : null, {
                status: r.statusCode,
                headers,
              }),
            );
          });
        },
      );
      q.setTimeout(12000, () => q.destroy(Error('Test timeout')));
      q.on('error', reject);
      q.end(payload);
    });
  };
  async function client(authorization?: string) {
    const c = new Client({ name: 'intelli-test-harness', version: '2' });
    await c.connect(
      new StreamableHTTPClientTransport(new URL('http://localhost/mcp'), {
        fetch: local,
        requestInit: authorization ? { headers: { authorization } } : undefined,
      }),
    );
    return c;
  }
  async function close() {
    await new Promise<void>((r) => server.close(() => r()));
    rmdirSync(dir);
  }
  return {
    socketPath,
    client,
    close,
    raw: (path: string, init?: RequestInit) => local('http://localhost' + path, init),
  };
}
