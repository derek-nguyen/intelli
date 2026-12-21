import pg from 'pg';
import { readFileSync } from 'node:fs';
import studio from '../ontology/studio.ts';
import { validate } from '../ontology/review.ts';
import type { Row } from '../ontology/records.ts';
import { access, type Access, isWorkspace, type StoredEvent, type Principal } from './contracts.ts';

export function database(connectionString = process.env.INTELLI_DATABASE_URL) {
  if (!connectionString || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(connectionString).hostname))
    throw Error('Set INTELLI_DATABASE_URL to a dedicated local database.');
  return new pg.Pool({ connectionString, connectionTimeoutMillis: 4000, statement_timeout: 10000 });
}
export function configuration(): Access {
  try {
    return access.parse(JSON.parse(readFileSync(process.env.INTELLI_ACCESS_FILE!, 'utf8')));
  } catch {
    throw Error('Missing or invalid Intelli access configuration.');
  }
}

export async function transaction<T>(pool: pg.Pool, work: (db: pg.PoolClient) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (e) {
    await db.query('ROLLBACK');
    throw e;
  } finally {
    db.release();
  }
}

export async function migrate(pool: pg.Pool, target: 1 | 2 = 2) {
  await transaction(pool, async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(761305)');
    await db.query(
      'CREATE TABLE IF NOT EXISTS intelli_migrations(version int PRIMARY KEY, applied_at timestamptz DEFAULT now())'
    );
    if (!(await db.query('SELECT 1 FROM intelli_migrations WHERE version=1')).rowCount)
      await db.query(`
      CREATE TABLE intelli_records (
        seq bigint GENERATED ALWAYS AS IDENTITY,
        owner text NOT NULL, id text NOT NULL, kind text NOT NULL, scope text NOT NULL,
        effective date NOT NULL, recorded date NOT NULL, payload jsonb NOT NULL,
        PRIMARY KEY(owner,id),
        CHECK (payload->>'id'=id AND payload->>'type'=kind AND payload->>'scope'=scope)
      );
      CREATE TABLE intelli_events (
        seq bigint GENERATED ALWAYS AS IDENTITY,
        owner text NOT NULL, client text NOT NULL, request text NOT NULL,
        fingerprint text NOT NULL, recorded_at timestamptz NOT NULL,
        data jsonb NOT NULL, PRIMARY KEY(owner,client,request)
      );
      CREATE UNIQUE INDEX one_verdict ON intelli_events(owner,(data->>'proposalId'))
        WHERE data->>'status' IN ('approved','rejected');
      INSERT INTO intelli_migrations(version) VALUES(1);
    `);
    if (target === 1 || (await db.query('SELECT 1 FROM intelli_migrations WHERE version=2')).rowCount) return;
    await db.query(`
      CREATE TABLE kb_collections (
        owner text NOT NULL, collection text NOT NULL, generation uuid NOT NULL, revision text NOT NULL,
        model text NOT NULL, dimensions int NOT NULL, checked_at timestamptz, stale boolean NOT NULL,
        PRIMARY KEY(owner,collection)
      );
      CREATE TABLE kb_revisions (
        owner text NOT NULL, collection text NOT NULL, id text NOT NULL, version int NOT NULL,
        revision text NOT NULL, path text NOT NULL, recorded timestamptz NOT NULL, document jsonb NOT NULL,
        PRIMARY KEY(owner,collection,id,version), UNIQUE(owner,collection,revision,path)
      );
      CREATE TABLE kb_current (
        links jsonb NOT NULL,
        owner text NOT NULL, collection text NOT NULL, id text NOT NULL, version int NOT NULL,
        PRIMARY KEY(owner,collection,id),
        FOREIGN KEY(owner,collection,id,version) REFERENCES kb_revisions
      );
      CREATE TABLE kb_vectors (
        owner text NOT NULL, collection text NOT NULL, fingerprint text NOT NULL, vector real[] NOT NULL,
        PRIMARY KEY(owner,collection,fingerprint)
      );
      CREATE TABLE kb_grants (
        owner text NOT NULL, collection text NOT NULL, client text NOT NULL,
        capability text NOT NULL CHECK (capability IN ('read','capture','revise')),
        grant_id uuid NOT NULL DEFAULT gen_random_uuid(), expires_at timestamptz NOT NULL,
        PRIMARY KEY(owner,collection,client,capability), UNIQUE(grant_id)
      );
      CREATE TABLE kb_requests (
        owner text NOT NULL, collection text NOT NULL, client text NOT NULL, request text NOT NULL,
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created timestamptz NOT NULL DEFAULT now(),
        grants jsonb NOT NULL, payload jsonb NOT NULL, base text NOT NULL,
        UNIQUE(owner,client,request)
      );
      CREATE TABLE kb_journal (
        seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, job uuid REFERENCES kb_requests NOT NULL,
        recorded timestamptz NOT NULL DEFAULT now(), event jsonb NOT NULL
      );
      CREATE INDEX kb_journal_job ON kb_journal(job,seq DESC);
      -- A single retry namespace, without granting goal clients access to note payloads.
      CREATE TABLE intelli_request_keys (
        owner text, client text, request text, PRIMARY KEY(owner,client,request)
      );
      INSERT INTO intelli_request_keys SELECT owner,client,request FROM intelli_events;
      CREATE FUNCTION reserve_intelli_request() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
      SET search_path = pg_catalog, public AS $$
      BEGIN
        INSERT INTO public.intelli_request_keys VALUES(NEW.owner,NEW.client,NEW.request);
        RETURN NEW;
      END $$;
      CREATE TRIGGER request_key BEFORE INSERT ON intelli_events
        FOR EACH ROW EXECUTE FUNCTION reserve_intelli_request();
      CREATE TRIGGER request_key BEFORE INSERT ON kb_requests
        FOR EACH ROW EXECUTE FUNCTION reserve_intelli_request();
      INSERT INTO intelli_migrations(version) VALUES(2);
    `);
  });
}

export async function insert(db: pg.PoolClient, owner: string, row: Row) {
  await db.query(
    'INSERT INTO intelli_records(owner,id,kind,scope,effective,recorded,payload) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [owner, row.id, row.type, row.scope, row.effective, row.recorded, row]
  );
}

export async function seed(pool: pg.Pool, owner: string) {
  const rows = studio();
  for (const goal of rows.filter((r) => r.type === 'Goal')) {
    goal.reportMetric = goal.id === 'income' ? 'ownership-income' : goal.id + '-progress';
    if (goal.id === 'income') goal.verifiedMetric = 'gross';
    rows.push({
      type: 'Metric',
      id: goal.reportMetric,
      label: goal.label + ' · reported',
      unit: goal.id === 'income' ? 'USD' : 'points',
      rule: 'latest report',
      source: 'studio',
      scope: goal.scope,
      effective: goal.effective,
      recorded: goal.recorded,
    });
  }
  validate(rows);
  await transaction(pool, async (db) => {
    await lock(db, owner);
    if ((await db.query('SELECT 1 FROM intelli_records WHERE owner=$1 LIMIT 1', [owner])).rowCount)
      throw Error('Seed requires an empty owner namespace.');
    for (const row of rows) await insert(db, owner, row);
  });
}

// Serialize the small single-owner write set, including creates without an existing row.
export async function lock(db: pg.PoolClient, owner: string) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [owner]);
}
export async function records(db: pg.PoolClient, owner: string) {
  return (
    await db.query<{ payload: Row }>('SELECT payload FROM intelli_records WHERE owner=$1 ORDER BY seq', [
      owner,
    ])
  ).rows.map((r) => r.payload);
}
export async function events(db: pg.PoolClient, { owner, client }: Principal, day: string, ids: Set<string>) {
  const rows = await db.query<{ data: StoredEvent }>(
    `SELECT data FROM intelli_events WHERE owner=$1
    AND recorded_at < ($2::date + 1)::timestamp AT TIME ZONE 'UTC' ORDER BY seq DESC`,
    [owner, day]
  );
  // A hidden verdict must not turn an already decided proposal back into a pending one.
  const hidden = new Set<string>();
  const visible = rows.rows
    .map((r) => r.data)
    .filter((e) => {
      const allowed =
        (!e.scope || e.scope === 'personal' || (e.scope === 'deal' && client.deal)) &&
        (!e.areaId || ids.has(e.areaId)) &&
        (!e.linkId || ids.has(e.linkId)) &&
        (e.change.action !== 'link_area' || (ids.has(e.change.areaId) && ids.has(e.change.initiativeId))) &&
        (!e.goalId || ids.has(e.goalId)) &&
        (!e.previous || ids.has(e.previous.id)) &&
        (!e.observationId || ids.has(e.observationId)) &&
        (e.change.action !== 'create_goal' || !e.change.parents?.some((id) => !ids.has(id))) &&
        e.evidenceIds.every((key) => ids.has(key));
      if (!allowed && e.proposalId && isWorkspace(e)) hidden.add(e.proposalId);
      return allowed;
    });
  return visible.filter((e) => !e.proposalId || !hidden.has(e.proposalId));
}
if (import.meta.main) {
  const pool = database();
  try {
    if (process.argv[2] === 'migrate') await migrate(pool);
    else if (process.argv[2] === 'seed') await seed(pool, configuration().owner);
    else throw Error('Use npm run db -- migrate or seed');
  } finally {
    await pool.end();
  }
}
