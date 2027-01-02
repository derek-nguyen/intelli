// Run on the agent's machine. Only the basename and file bytes cross MCP.
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { link, open, readFile, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError,
} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

const chunk = 16384;
const limit = 25 * 1024 * 1024;
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const file = z.object({
  id: z.uuid(),
  size: z.int().positive().max(limit),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
const inventory = z.object({ version: z.int().nonnegative(), files: z.array(file) });
const receipt = z.object({ attachmentId: z.uuid(), version: z.int() });
const part = z.object({
  offset: z.int(),
  data: z.base64().max(21848),
  nextOffset: z.int().nullable(),
  sha256: z.string(),
});

class TransferError extends Error {}
type Call = (name: string, args: Record<string, unknown>) => Promise<unknown>;

export function withRetries(send: Call): Call {
  return async (name, args) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await send(name, args);
      } catch (error) {
        const transient =
          (error instanceof TypeError && ['fetch failed', 'terminated'].includes(error.message)) ||
          (error instanceof StreamableHTTPError && [408, 429, 502, 503, 504].includes(error.code ?? 0)) ||
          (error instanceof McpError && error.code === ErrorCode.RequestTimeout);
        if (!transient || attempt >= 2) throw error;
        await wait(250 * 2 ** attempt);
      }
    }
  };
}

async function localBytes(path: string) {
  const handle = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || !stat.size || stat.size > limit)
      throw new TransferError('Expected a nonempty regular file up to 25 MiB');
    const bytes = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset);
      if (!bytesRead) throw new TransferError('Source changed during read');
      offset += bytesRead;
    }
    if ((await handle.stat()).mtimeMs !== stat.mtimeMs) throw new TransferError('Source changed during read');
    return bytes;
  } finally {
    await handle.close();
  }
}

export async function upload(
  call: Call,
  noteId: string,
  path: string,
  retry?: { requestId: string; expectedVersion: number },
) {
  const bytes = await localBytes(path);
  const list = async () => inventory.parse(await call('list_note_attachments', { noteId }));
  const identity = retry ?? { requestId: randomUUID(), expectedVersion: (await list()).version };
  const meta = { noteId, ...identity, name: basename(path), size: bytes.length, sha256: digest(bytes) };
  // Keep the recovery arguments available even if the process is interrupted after publication.
  console.error('Exact upload retry arguments:', identity.requestId, identity.expectedVersion);
  let offset = 0;
  while (offset < bytes.length) {
    const data = bytes.subarray(offset, offset + chunk).toString('base64');
    const result = await call('upload_note_attachment', { ...meta, offset, data });
    const done = receipt.safeParse(result);
    if (done.success) {
      const { attachmentId, version } = done.data;
      const confirmed = (await list()).files.find((f) => f.id === attachmentId);
      if (
        version !== identity.expectedVersion + 1 ||
        confirmed?.size !== meta.size ||
        confirmed.sha256 !== meta.sha256
      )
        throw new TransferError('Upload could not be verified');
      return { noteId, attachmentId, version, size: meta.size, sha256: meta.sha256 };
    }
    // An identical retry can skip parts already staged by the original request.
    const next = z.object({ nextOffset: z.int(), version: z.int() }).parse(result);
    if (
      next.version !== identity.expectedVersion ||
      next.nextOffset <= offset ||
      next.nextOffset >= bytes.length ||
      next.nextOffset % chunk
    )
      throw new TransferError('Invalid upload offset or version');
    offset = next.nextOffset;
  }
  throw new TransferError('Missing upload receipt');
}

export async function download(call: Call, noteId: string, attachmentId: string, path: string) {
  const list = inventory.parse(await call('list_note_attachments', { noteId }));
  const selected = list.files.find((f) => f.id === attachmentId);
  if (!selected) throw new TransferError('Attachment not found on this note');
  const { size, sha256 } = selected;
  const bytes = Buffer.alloc(size);
  for (let offset = 0; offset < size; offset += chunk) {
    const response = part.parse(await call('read_note_attachment', { noteId, attachmentId, offset }));
    const data = Buffer.from(response.data, 'base64');
    const end = Math.min(offset + chunk, size);
    if (
      response.offset !== offset ||
      response.sha256 !== sha256 ||
      data.length !== end - offset ||
      response.nextOffset !== (end === size ? null : end)
    )
      throw new TransferError('Invalid download chunk');
    data.copy(bytes, offset);
  }
  if (digest(bytes) !== sha256) throw new TransferError('Download checksum mismatch');

  // Publish the complete file atomically, without replacing an existing file or symlink.
  const temp = join(dirname(path), '.intelli-' + randomUUID());
  const handle = await open(temp, 'wx', 0o600);
  try {
    await handle.writeFile(bytes);
    await link(temp, path);
  } finally {
    await handle.close();
    await unlink(temp);
  }
  return { noteId, attachmentId, size, sha256 };
}

async function main() {
  const [op, noteId, value, extra, version, ...rest] = process.argv.slice(2);
  const valid =
    op === 'upload'
      ? extra === undefined ||
        (z.uuid().safeParse(extra).success && /^\d+$/.test(version) && Number.isSafeInteger(Number(version)))
      : op === 'download' && z.uuid().safeParse(value).success && extra && version === undefined;
  if (!valid || !value || rest.length || !z.uuid().safeParse(noteId).success)
    throw new TransferError(
      'Usage: note-file upload NOTE FILE [REQUEST_ID VERSION] | download NOTE ATTACHMENT DESTINATION',
    );
  const { INTELLI_MCP_URL, INTELLI_MCP_TOKEN_FILE, INTELLI_MCP_TOKEN } = process.env;
  if (!INTELLI_MCP_URL) throw new TransferError('Set INTELLI_MCP_URL to your trusted Intelli /mcp endpoint');
  const url = new URL(INTELLI_MCP_URL);
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (!local && url.protocol !== 'https:') ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/mcp'
  )
    throw new TransferError('Use HTTPS or loopback HTTP with the /mcp path');
  const token = (
    INTELLI_MCP_TOKEN_FILE ? await readFile(INTELLI_MCP_TOKEN_FILE, 'utf8') : INTELLI_MCP_TOKEN
  )?.trim();
  if (!token) throw new TransferError('Set INTELLI_MCP_TOKEN_FILE or INTELLI_MCP_TOKEN');
  const client = new Client({ name: 'intelli-note-file', version: '1.0.0' });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(url, {
        requestInit: { headers: { Authorization: 'Bearer ' + token }, redirect: 'error' },
      }),
    );
    const call = withRetries(async (name, args) => {
      const result = await client.callTool({ name, arguments: args });
      if (result.isError) {
        const code = z
          .object({ code: z.string().regex(/^[a-z_]{1,48}$/) })
          .safeParse(result.structuredContent);
        throw new TransferError(code.success ? code.data.code : 'Tool refused');
      }
      return result.structuredContent;
    });
    const result =
      op === 'upload'
        ? await upload(
            call,
            noteId,
            value,
            extra ? { requestId: extra, expectedVersion: Number(version) } : undefined,
          )
        : await download(call, noteId, value, extra);
    console.log(JSON.stringify(result));
  } finally {
    await client.close();
  }
}

if (import.meta.main) {
  main().catch((error) => {
    // SDK and validation errors can include private server responses.
    const message =
      error instanceof TransferError
        ? error.message
        : error instanceof StreamableHTTPError
          ? 'MCP HTTP ' + error.code
          : error.code === 'EEXIST'
            ? 'Destination already exists'
            : error.code === 'ENOENT'
              ? 'Local file or directory not found'
              : 'Transfer failed. Check the endpoint, credentials, tool names and file permissions.';
    console.error(message);
    process.exitCode = 1;
  });
}
