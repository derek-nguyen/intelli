import type pg from 'pg';
import { z } from 'zod';
import { transaction } from './db.ts';
import { digest, type Encoder } from './embedding.ts';
import type { Note } from './markdown.ts';
import { personalScope } from './personal-contract.ts';

const scope = [personalScope.owner, personalScope.collection];
const collection = "owner=$1 AND collection=$2 AND model='personal-markdown-v1'";
const batchSize = 32;
const stamp = (model: Encoder) => digest([model.version, model.dimensions, 'passages-v1'].join(':'));

export const indexHealth = z.strictObject({
  status: z.enum(['building', 'ready', 'unavailable']),
  indexed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  reason: z
    .enum(['pending', 'incomplete', 'model_mismatch', 'encoding_failed', 'index_unavailable', 'query_failed'])
    .optional(),
});
type Health = z.infer<typeof indexHealth>;
const checkpoint = indexHealth.extend({ generation: z.uuid(), model: z.string() });
type Snapshot = { generation: string; semantic_index?: unknown };

// Keep the Markdown marker used by the reader and heartbeat. Only the operator
// runs this additive migration. Old API and worker builds ignore the column.
export async function prepareIndex(pool: pg.Pool) {
  await transaction(pool, async (db) => {
    await db.query("SET LOCAL lock_timeout='2s'");
    if (
      !(
        await db.query(
          `SELECT 1 FROM kb_collections WHERE ${collection}
        AND current_database()='intelli_personal'`,
          scope,
        )
      ).rowCount
    )
      throw Error('Expected personal collection');
    const installed = await db.query(`SELECT 1 FROM pg_attribute WHERE attrelid='kb_collections'::regclass
      AND attname='semantic_index' AND NOT attisdropped`);
    if (!installed.rowCount)
      await db.query('ALTER TABLE kb_collections ADD COLUMN IF NOT EXISTS semantic_index jsonb');
  });
}

type Source = { title: string; passages: { text: string; fingerprint: string }[] };
function passages(documents: Source[]) {
  const unique = new Map<string, string>();
  for (const doc of documents) {
    for (const p of doc.passages) {
      // Imported titles may differ from the original Markdown filename.
      if (!p.text) p.fingerprint = digest(doc.title);
      unique.set(p.fingerprint, p.text || doc.title);
    }
  }
  return unique;
}

function valid(v: number[], model: Encoder) {
  return v.length === model.dimensions && v.every(Number.isFinite) && v.some((x) => x !== 0);
}

// The caller holds the personal worker's singleton lock. Inference never holds
// a transaction. A save invalidates the old checkpoint by changing generation.
export async function buildIndex(pool: pg.Pool, model: Encoder) {
  const { generation, documents } = await transaction(pool, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const {
      rows: [snap],
    } = await db.query<Snapshot>(`SELECT generation FROM kb_collections WHERE ${collection}`, scope);
    const { rows } = await db.query<Source>(
      `SELECT document->>'title' AS title, document->'passages' AS passages
      FROM kb_current JOIN kb_revisions USING(owner,collection,id,version) WHERE owner=$1 AND collection=$2`,
      scope,
    );
    return { generation: snap.generation, documents: rows };
  });
  const current = passages(documents);
  const prefix = stamp(model) + ':';
  const keys = [...current.keys()].map((key) => prefix + key);
  // Invalid or incomplete batches are safe to rebuild after a crash.
  const stored = await pool.query<{ fingerprint: string }>(
    `SELECT fingerprint FROM kb_vectors
    WHERE owner=$1 AND collection=$2 AND cardinality(vector)=$3 AND CASE WHEN array_ndims(vector)=1
      THEN array_position(vector,NULL) IS NULL ELSE false END AND NOT vector && ARRAY['NaN','Infinity','-Infinity']::real[]
    AND vector <> array_fill(0::real, ARRAY[$3::int])`,
    [...scope, model.dimensions],
  );
  const known = new Set(stored.rows.map((row) => row.fingerprint));
  const missing = [...current].filter(([key]) => !known.has(prefix + key));
  const total = current.size;
  let indexed = total - missing.length;

  async function publish(health: Health, batch: [string, number[]][] = []) {
    return transaction(pool, async (db) => {
      const result = await db.query(
        `UPDATE kb_collections SET semantic_index=$4
        WHERE ${collection} AND generation=$3`,
        [...scope, generation, { ...health, generation, model: stamp(model) }],
      );
      if (!result.rowCount) return false;
      if (batch.length) {
        await db.query(
          `INSERT INTO kb_vectors(owner,collection,fingerprint,vector)
          SELECT $1,$2,key,embedding FROM jsonb_to_recordset($3::jsonb) AS b(key text,embedding real[])
          ON CONFLICT(owner,collection,fingerprint) DO UPDATE SET vector=excluded.vector`,
          [...scope, JSON.stringify(batch.map(([key, embedding]) => ({ key: prefix + key, embedding })))],
        );
      }
      if (health.status === 'ready') {
        await db.query(
          'DELETE FROM kb_vectors WHERE owner=$1 AND collection=$2 AND NOT (fingerprint=ANY($3::text[]))',
          [...scope, keys],
        );
      }
      return true;
    });
  }

  if (missing.length && !(await publish({ status: 'building', indexed, total, reason: 'incomplete' })))
    return;
  for (let i = 0; i < missing.length; i += batchSize) {
    const batch: [string, number[]][] = [];
    try {
      for (const [key, text] of missing.slice(i, i + batchSize)) {
        const vector = await model.encode(text);
        if (!valid(vector, model)) throw Error('Invalid embedding');
        batch.push([key, vector]);
      }
    } catch {
      await publish({ status: 'unavailable', indexed, total, reason: 'encoding_failed' });
      return;
    }
    indexed += batch.length;
    if (!(await publish({ status: 'building', indexed, total, reason: 'incomplete' }, batch))) return;
  }
  if (await publish({ status: 'ready', indexed, total })) return generation;
}

export async function indexGeneration(pool: pg.Pool) {
  const {
    rows: [row],
  } = await pool.query<Snapshot>(`SELECT generation FROM kb_collections WHERE ${collection}`, scope);
  return row.generation;
}

export async function personalVectors(
  db: pg.PoolClient,
  snap: Snapshot,
  notes: Note[],
  model: Encoder,
): Promise<{ health: Health; vectors: Map<string, number[]> | null }> {
  const current = passages(notes.map((n) => n.document));
  const total = current.size;
  const saved = checkpoint.safeParse(snap.semantic_index).data;
  const unavailable = (reason: Health['reason'], indexed = 0): { health: Health; vectors: null } => ({
    health: { status: 'unavailable', indexed, total, reason },
    vectors: null,
  });
  if (snap.semantic_index === undefined || (snap.semantic_index !== null && !saved))
    return unavailable('index_unavailable');
  if (!saved || saved.generation !== snap.generation)
    return { health: { status: 'building', indexed: 0, total, reason: 'pending' }, vectors: null };
  if (saved.model !== stamp(model)) return unavailable('model_mismatch');
  if (saved.total !== total || saved.indexed > total) return unavailable('incomplete');
  if (saved.status !== 'ready')
    return {
      health: { status: saved.status, indexed: saved.indexed, total, reason: saved.reason },
      vectors: null,
    };
  if (saved.indexed !== total) return unavailable('incomplete');
  const prefix = saved.model + ':';
  const vectors = new Map<string, number[]>();
  await db.query('SAVEPOINT personal_vectors');
  try {
    // Bound decoding memory for large collections. Keep one repeatable-read snapshot.
    await db.query(
      `DECLARE personal_scan NO SCROLL CURSOR FOR SELECT fingerprint,vector
      FROM kb_vectors WHERE owner=$1 AND collection=$2`,
      scope,
    );
    for (;;) {
      const { rows } = await db.query<{ fingerprint: string; vector: number[] }>(
        'FETCH 512 FROM personal_scan',
      );
      for (const row of rows) {
        if (!row.fingerprint.startsWith(prefix)) continue;
        const key = row.fingerprint.slice(prefix.length);
        if (current.has(key) && valid(row.vector, model)) vectors.set(key, row.vector);
      }
      if (rows.length < 512) break;
    }
    await db.query('CLOSE personal_scan');
  } catch {
    await db.query('ROLLBACK TO SAVEPOINT personal_vectors');
    return unavailable('index_unavailable');
  }
  if (vectors.size !== total) return unavailable('incomplete', vectors.size);
  return { health: { status: 'ready', indexed: total, total }, vectors };
}
