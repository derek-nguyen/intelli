import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { grant, id, permission } from './contracts.ts';

const credential = z.strictObject({
  id,
  token: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.iso.datetime(),
});
export const binding = z
  .strictObject({
    enabled: z.literal(true),
    audience: z.literal('intelli-mcp'),
    owner: z.literal('studio'),
    clients: z.array(credential).min(1),
  })
  .refine(
    ({ clients }) =>
      new Set(clients.map((c) => c.id)).size === clients.length &&
      new Set(clients.map((c) => c.token)).size === clients.length
  );

// Grant configuration can disappear independently of authentication.
export const delegation = z.strictObject({
  clientId: id.refine((value) => value.startsWith('composio-') && value.length > 9),
  knowledge: id.optional(),
  proposal: permission.optional(),
  report: grant.optional(),
});

export function fromFile(path: string | undefined): unknown {
  if (!path) return undefined;
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function delegated(owner: string, client: string, collection: string) {
  const config = binding.parse(fromFile(process.env.INTELLI_REMOTE_FILE));
  const scope = delegation.parse(fromFile(process.env.INTELLI_GRANTS_FILE));
  return (
    config.owner === owner &&
    scope.clientId === client &&
    scope.knowledge === collection &&
    config.clients.some((c) => c.id === client && Date.parse(c.expiresAt) > Date.now())
  );
}
