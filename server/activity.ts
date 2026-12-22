import type pg from 'pg';
import { z } from 'zod';

export const publication = z.strictObject({
  receiptId: z.uuid(),
  client: z.string(),
  reason: z.string(),
  requestedAt: z.iso.datetime(),
  verifiedAt: z.iso.datetime(),
});

// A replay can verify against an existing head. Only the request that prepared
// that commit gets credit for its changes.
export async function publications(
  db: pg.PoolClient,
  scope: { owner: string; collection: string },
  access: 'operator' | { client: string; grants: object; noteId: string }
) {
  const restricted = access !== 'operator';
  const rows = await db.query(
    `SELECT j.event->>'revision' AS revision, j.event->'ids' AS ids, r.id, r.client, r.payload->>'reason' AS reason,
            r.created, j.recorded
       FROM kb_requests r JOIN kb_journal j ON r.id=j.job
      WHERE r.owner=$1 AND r.collection=$2 AND j.event->>'status'='verified'
        AND j.event->>'candidate'=j.event->>'revision'
        ${restricted ? "AND r.client=$3 AND r.grants <@ $4::jsonb AND (j.event->'ids') ? $5" : ''}`,
    restricted
      ? [scope.owner, scope.collection, access.client, access.grants, access.noteId]
      : [scope.owner, scope.collection]
  );
  const byRevision = new Map<string, { ids: string[]; details: z.infer<typeof publication> }>(
    rows.rows.map((r) => [
      r.revision,
      {
        ids: r.ids,
        details: {
          receiptId: r.id,
          client: r.client,
          reason: r.reason,
          requestedAt: r.created.toISOString(),
          verifiedAt: r.recorded.toISOString(),
        },
      },
    ])
  );
  return (revision: string, id: string) => {
    const match = byRevision.get(revision);
    return match?.ids.includes(id) ? match.details : undefined;
  };
}
