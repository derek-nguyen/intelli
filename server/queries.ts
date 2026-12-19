import type pg from 'pg';
import type { Row } from '../ontology/records.ts';
import { review, snapshot } from '../ontology/review.ts';
import { events, records, transaction } from './db.ts';
import { parse, Problem, queries, today, type Principal, type View } from './contracts.ts';

export function scopes(who: Principal) {
  return who.client.deal ? ['personal', 'deal'] : ['personal'];
}
export function goalState(rows: Row[], goal: Row<'Goal'>, period?: string) {
  const metric = rows.find((r) => r.id === goal.reportMetric);
  if (metric?.type !== 'Metric') throw new Problem('not_found');
  const reports = rows
    .filter(
      (r): r is Row<'Observation'> => r.type === 'Observation' && r.subject === goal.id && r.metric === metric.id
    )
    .reverse()
    .sort((a, b) => b.effective.localeCompare(a.effective));
  const latest = reports.find((r) => !period || r.period === period);
  const revisions = rows.filter((r): r is Row<'Milestone'> => r.type === 'Milestone' && r.goal === goal.id);
  const replaced = new Set(revisions.map((m) => m.supersedes));
  const milestones = revisions
    .filter((m) => !replaced.has(m.id))
    .map((m) => ({
      ...m,
      gap: latest?.value == null ? null : Math.max(0, m.value - latest.value),
      surplus: latest?.value == null ? null : Math.max(0, latest.value - m.value),
    }));
  return {
    id: goal.id,
    label: goal.label,
    parents: goal.parents ?? [],
    metricId: metric.id,
    unit: metric.unit,
    version: 1 + reports.length + revisions.length,
    milestones,
    latest: latest ?? null,
    issue: latest ? null : 'No report for this period',
    recent: reports.slice(0, 10),
    source: goal.source,
  };
}
export type GoalView = ReturnType<typeof goalState>;

function paginate<T>(view: View, list: T[], limit = 25, cursor?: string) {
  const encode = (n: number) => Buffer.from(view + '-' + n).toString('base64url');
  const start = cursor === undefined ? 0 : Number(Buffer.from(cursor, 'base64url').toString().split('-')[1]);
  if (
    !Number.isSafeInteger(start) ||
    start < 0 ||
    start > list.length ||
    (cursor !== undefined && cursor !== encode(start))
  )
    throw new Problem('invalid_input');
  return {
    items: list.slice(start, start + limit),
    nextCursor: start + limit < list.length ? encode(start + limit) : null,
  };
}

export async function read(pool: pg.Pool, who: Principal, view: View, input: unknown) {
  const q: {
    day?: string;
    goalId?: string;
    year?: number;
    currency?: string;
    period?: string;
    id?: string;
    opportunityId?: string;
    cursor?: string;
    limit?: number;
  } = parse(queries[view], input);
  const day = q.day ?? today();
  return transaction(pool, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const all = await records(db, who.owner);
    const rows = snapshot(all, day, scopes(who));
    const ids = new Set(rows.map((r) => r.id));
    const goals = rows.filter((r) => r.type === 'Goal').filter((g) => !q.goalId || g.id === q.goalId);
    if (q.goalId && !goals.length) throw new Problem('not_found');
    function page<T>(list: T[]) {
      return { day, ...paginate(view, list, q.limit, q.cursor) };
    }
    if (view === 'goals' || view === 'decisions') {
      const log = await events(db, who, day, ids);
      if (view === 'goals') {
        const closed = new Set(log.filter((e) => e.status !== 'pending').map((e) => e.proposalId));
        const pending = log.filter(
          (e) => e.status === 'pending' && !closed.has(e.proposalId) && (!q.goalId || e.goalId === q.goalId)
        );
        const result = page(goals.map((g) => goalState(rows, g, q.period)));
        return { ...result, pending: pending.slice(0, 100), morePending: pending.length > 100 };
      }
      const history = review(all, day, { scopes: scopes(who) }).history;
      return page([
        ...log.filter((e) => !q.goalId || e.goalId === q.goalId),
        ...history.filter((d) => !q.goalId || d.goals?.includes(q.goalId!)),
      ]);
    }
    if (view === 'evidence') {
      const evidence = rows.filter(
        (r) =>
          ['Evidence', 'WorkSample', 'IncomeEvent', 'Observation'].includes(r.type) && (!q.id || r.id === q.id)
      );
      if (q.id && !evidence.length) throw new Problem('not_found');
      return page(evidence);
    }
    const incomeGoal = goals.find((g) => g.verifiedMetric === 'gross');
    const options = {
      scopes: scopes(who),
      year: q.year ?? Number(day.slice(0, 4)) - 1,
      currency: q.currency ?? 'USD',
    };
    if (view === 'income') {
      if (!incomeGoal) throw new Problem('not_found');
      return page([{ goalId: incomeGoal.id, ...review(all, day, { ...options, goal: incomeGoal.id }).income }]);
    }
    if (view === 'today') {
      const { due, reviews } = review(all, day, options);
      return page([
        ...due.map((task) => {
          const initiative = rows.find((row) => row.id === task.initiative);
          return { ...task, goalIds: initiative?.type === 'Initiative' ? initiative.goals : [] };
        }),
        ...reviews,
      ]);
    }
    const opportunities = rows
      .filter((r) => r.type === 'Opportunity')
      .filter((r) => (!q.opportunityId || r.id === q.opportunityId) && (!q.goalId || r.goals.includes(q.goalId)));
    if (q.opportunityId && !opportunities.length) throw new Problem('not_found');
    return page(
      opportunities.flatMap((o) =>
        o.goals
          .filter((id) => !q.goalId || id === q.goalId)
          .map((goal) => {
            const { scenarios, skills, findings } = review(all, day, { ...options, goal, opportunity: o.id });
            return { opportunity: o, goalId: goal, scenarios, skills, findings };
          })
      )
    );
  });
}
