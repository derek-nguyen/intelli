import type { IncomingMessage, ServerResponse } from 'node:http';
import type pg from 'pg';
import { attach, bundle, download, fileLimit, listAttachments, removeAttachment } from './attachments.ts';
import { Problem } from './contracts.ts';
import { json } from './mcp.ts';

async function body(req: IncomingMessage) {
  if (req.headers['content-type'] !== 'application/octet-stream') throw new Problem('invalid_input');
  const length = Number(req.headers['content-length']);
  if (!Number.isInteger(length) || length <= 0) throw new Problem('invalid_input');
  if (length > fileLimit) throw new Problem('too_large');
  const bytes = Buffer.alloc(length);
  let offset = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if (offset + chunk.length > length) throw new Problem('too_large');
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (offset !== length) throw new Problem('invalid_input');
  return bytes;
}

// The host checks the session and request origin before routing here.
export async function serveAttachment(
  pool: pg.Pool,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  state: () => Promise<string>,
) {
  const scope = { actor: 'owner', pool };
  const [, , noteId, action, attachmentId, ...extra] = url.pathname.split('/');
  if (extra.length || url.search) throw new Problem('not_found');
  const reply = (value: unknown) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(value));
  };
  if (req.method === 'POST' && !attachmentId) {
    if (action === 'upload') {
      let name: string;
      try {
        name = decodeURIComponent(String(req.headers['x-file-name'] ?? ''));
      } catch {
        throw new Problem('invalid_input');
      }
      const bytes = await body(req);
      if ((await state()) !== 'active') throw new Problem('unauthorized');
      return reply(
        await attach(
          scope,
          {
            noteId,
            name,
            requestId: req.headers['x-request-id'],
            expectedVersion: Number(req.headers['x-set-version']),
          },
          bytes,
        ),
      );
    }
    if (action === 'remove') {
      const input = await json(req);
      if ((await state()) !== 'active') throw new Problem('unauthorized');
      return reply(await removeAttachment(scope, { ...(input as object), noteId }));
    }
  }
  if (req.method !== 'GET') throw new Problem('not_found');
  if (!action && !attachmentId) return reply(await listAttachments(scope, { noteId }));
  if (action === 'bundle' && !attachmentId) {
    const zip = await bundle(scope, { noteId });
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="note-' + noteId + '.zip"',
    });
    res.end(zip);
    return;
  }
  if ((action === 'download' || action === 'preview') && attachmentId) {
    const f = await download(scope, { noteId, attachmentId });
    const preview = action === 'preview';
    if (preview && f.mime === 'application/octet-stream') throw new Problem('not_found');
    const filename = encodeURIComponent(f.name).replace(/'/g, '%27');
    res.writeHead(200, {
      'Content-Type': preview ? f.mime : 'application/octet-stream',
      'Content-Disposition': (preview ? 'inline' : 'attachment') + "; filename*=UTF-8''" + filename,
      'Content-Security-Policy':
        "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    res.end(f.bytes);
    return;
  }
  throw new Problem('not_found');
}
