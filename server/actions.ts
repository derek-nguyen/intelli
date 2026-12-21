import { createHash, randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { Row } from '../ontology/records.ts';
import { snapshot, validate } from '../ontology/review.ts';
import {
  actions,
  canReport,
  canPropose,
  change,
  parse,
  Problem,
  type Action,
  type Change,
  type Command,
  type Event,
  type Principal,
  type Receipt,
} from './contracts.ts';
import { events, insert, lock, records, transaction } from './db.ts';
import { goalState, scopes } from './queries.ts';

function permit(who: Principal, action: Action, intent?: Change) {
  const { client } = who;
  if (client.reviewer) return;
  if (action === 'propose_change' && canPropose(client)) return;
  if (action === 'record_progress' && canReport(client)) {
    const grant = client.report!;
    if (
      !intent ||
      (intent.action === 'record_progress' &&
        grant.goalId === intent.goalId &&
        grant.metricId === intent.metricId &&
        grant.unit === intent.unit &&
        grant.period === intent.period)
    )
      return;
  }
  throw new Problem('forbidden');
}

function prepare(rows: Row[], who: Principal, intent: Change, base: number, on: string, delegated: boolean) {
  const common = { scope: 'personal', effective: on, recorded: on, source: who.client.id };
  const additions: Row[] = [];
  if (intent.action === 'create_goal') {
    if (base !== 0) throw new Problem('version_conflict');
    const parents = intent.parents ?? [];
    if (parents.some((id) => !rows.some((r) => r.type === 'Goal' && r.id === id)))
      throw new Problem('not_found');
    if (new Set(parents).size !== parents.length) throw new Problem('invalid_input');
    const goalId = randomUUID(),
      metric = randomUUID();
    additions.push(
      {
        ...common,
        id: metric,
        type: 'Metric',
        label: intent.label + ' · reported',
        unit: intent.unit,
        rule: 'latest report',
      },
      { ...common, id: goalId, type: 'Goal', label: intent.label, parents, reportMetric: metric }
    );
    return { goalId, additions };
  }
  const goal = rows.find((r) => r.id === intent.goalId);
  if (goal?.type !== 'Goal') throw new Problem('not_found');
  const state = goalState(rows, goal, intent.action === 'record_progress' ? intent.period : undefined);
  if (state.version !== base) throw new Problem('version_conflict');
  if (state.metricId !== intent.metricId || state.unit !== intent.unit) throw new Problem('invalid_input');
  if (intent.action === 'set_milestone') {
    const earlier = state.milestones.find((m) => m.label === intent.tier);
    additions.push({
      ...common,
      id: randomUUID(),
      type: 'Milestone',
      goal: goal.id,
      metric: goal.verifiedMetric ?? state.metricId,
      label: intent.tier,
      value: intent.value,
      confirmed: true,
      window: intent.window,
      deadline: intent.deadline,
      supersedes: earlier?.id,
    });
  } else {
    if (intent.observedOn > on) throw new Problem('invalid_input');
    if (delegated && state.latest && intent.observedOn <= state.latest.effective)
      throw new Problem('forbidden');
    const prior = [...rows]
      .reverse()
      .find(
        (r) =>
          r.type === 'Observation' &&
          r.subject === goal.id &&
          r.metric === state.metricId &&
          r.period === intent.period &&
          r.effective === intent.observedOn
      );
    additions.push({
      ...common,
      id: randomUUID(),
      type: 'Observation',
      label: 'Reported progress',
      subject: goal.id,
      metric: state.metricId,
      value: intent.value,
      period: intent.period,
      source: intent.source,
      client: who.client.id,
      effective: intent.observedOn,
      supersedes: prior?.id,
    });
  }
  return { goalId: goal.id, additions };
}

export async function write(
  pool: pg.Pool,
  current: () => Principal,
  action: Action,
  input: unknown
): Promise<Receipt> {
  const who = current();
  permit(who, action);
  const command = { action, ...parse(actions[action], input) } as Command;
  const { requestId, expectedVersion } = command;
  const fingerprint = createHash('sha256').update(JSON.stringify(command)).digest('hex');
  const { owner, client } = who;
  const grant =
    action === 'propose_change'
      ? client.proposal?.id
      : action === 'record_progress' && !client.reviewer
        ? client.report?.id
        : undefined;
  return transaction(pool, async (db) => {
    await lock(db, owner);
    const stamp = new Date().toISOString(),
      day = stamp.slice(0, 10);
    const all = await records(db, owner);
    const rows = snapshot(all, day, scopes(who));
    const ids = new Set(rows.map((r) => r.id));
    const log = await events(db, who, day, ids);
    const prior = await db.query<{ fingerprint: string }>(
      'SELECT fingerprint FROM intelli_events WHERE owner=$1 AND client=$2 AND request=$3',
      [owner, client.id, requestId]
    );
    const check = (intent: Change) => {
      const fresh = current();
      if (fresh.owner !== owner || JSON.stringify(fresh.client) !== JSON.stringify(client))
        throw new Problem('forbidden');
      permit(fresh, action, intent);
    };
    if (prior.rowCount) {
      const event = log.find((e) => e.client === client.id && e.requestId === requestId);
      if (!event) throw new Problem('not_found');
      check(event.change);
      if (prior.rows[0].fingerprint !== fingerprint) throw new Problem('version_conflict');
      if (event.grant !== grant) throw new Problem('forbidden');
      return publicReceipt(event);
    }
    let intent: Change,
      proposalId: string | undefined,
      evidenceIds: string[] = [],
      reason: string | undefined;
    let status: Receipt['status'] = 'recorded';
    if (command.action === 'approve_change' || command.action === 'reject_change') {
      proposalId = command.proposalId;
      const pending = log.find((e) => e.proposalId === proposalId && e.status === 'pending');
      if (!pending) throw new Problem('not_found');
      if (
        log.some((e) => e.proposalId === proposalId && e.status !== 'pending') ||
        expectedVersion !== pending.expectedVersion
      )
        throw new Problem('version_conflict');
      status = command.action === 'approve_change' ? 'approved' : 'rejected';
      intent = pending.change;
      evidenceIds = pending.evidenceIds;
      reason = command.reason;
    } else if (command.action === 'propose_change') {
      status = 'pending';
      proposalId = randomUUID();
      intent = command.change;
      evidenceIds = command.evidenceIds ?? [];
      if (
        evidenceIds.some(
          (id) =>
            !rows.some(
              (r) => r.id === id && ['WorkSample', 'Evidence', 'IncomeEvent', 'Observation'].includes(r.type)
            )
        )
      )
        throw new Problem('not_found');
      reason = command.reason;
    } else {
      const { requestId: _, expectedVersion: __, ...payload } = command;
      intent = parse(change, payload);
    }
    check(intent);
    let goalId = 'goalId' in intent ? intent.goalId : undefined;
    let observationId: string | undefined;
    let previous: Event['previous'];
    let version = expectedVersion;
    if (status !== 'rejected') {
      const prepared = prepare(
        rows,
        who,
        intent,
        expectedVersion,
        day,
        !client.reviewer && status === 'recorded'
      );
      const replaced = prepared.additions.find((row) => row.supersedes)?.supersedes;
      const previousRow = rows.find((row) => row.id === replaced);
      if (
        (previousRow?.type === 'Milestone' || previousRow?.type === 'Observation') &&
        previousRow.value !== undefined
      )
        previous = { id: previousRow.id, value: previousRow.value };
      validate([...all, ...prepared.additions]);
      if (status !== 'pending') {
        goalId = prepared.goalId;
        version++;
        for (const row of prepared.additions) {
          await insert(db, owner, row);
          if (row.type === 'Observation') observationId = row.id;
        }
      }
    }
    const event: Event = {
      status,
      actor: owner,
      client: client.id,
      action,
      requestId,
      expectedVersion,
      goalId,
      observationId,
      proposalId,
      recordedAt: stamp,
      version,
      reason,
      evidenceIds,
      change: intent,
      previous,
      grant,
    };
    await db.query(
      'INSERT INTO intelli_events(owner,client,request,fingerprint,recorded_at,data) VALUES($1,$2,$3,$4,$5,$6)',
      [owner, client.id, requestId, fingerprint, stamp, event]
    );
    check(intent);
    return publicReceipt(event);
  }).catch((error) => {
    if (error.constraint === 'intelli_request_keys_pkey') throw new Problem('version_conflict');
    throw error;
  });
}

function publicReceipt(event: Event): Receipt {
  const { status, requestId, goalId, observationId, proposalId, version, recordedAt } = event;
  return { status, requestId, goalId, observationId, proposalId, version, recordedAt };
}
