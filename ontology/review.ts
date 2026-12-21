import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import studio from './studio.ts';
import type { Kind, Row } from './records.ts';

interface Rule { range?: string; multivalued?: boolean; required?: boolean }
const { classes }: {classes: Record<string, {abstract?: boolean; attributes?: Record<string, Rule>}>} =
  parse(readFileSync(new URL('./relationships.yaml', import.meta.url), 'utf8'));

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

// Integrity checks are for the trusted fixture author, never a reader query.
export function validate(records: Row[]) {
  const index = new Map<string, Row>();
  for (const row of records) {
    if (!Object.hasOwn(classes, row.type) || classes[row.type].abstract) throw Error('Unknown record type');
    for (const key of Object.keys(classes.Record.attributes!)) {
      if (!Reflect.get(row, key)) throw Error('Missing ' + key);
    }
    if (index.has(row.id)) throw Error('Duplicate ID ' + row.id);
    index.set(row.id, row);
  }
  const pairs = new Set<string>();
  for (const row of records) {
    if (row.type === 'AreaInitiative') {
      const pair = JSON.stringify([row.area, row.initiative]);
      if (pairs.has(pair)) throw Error('Duplicate area membership');
      pairs.add(pair);
    }
    for (const [key, rule] of Object.entries(classes[row.type].attributes || {})) {
      const value: unknown = Reflect.get(row, key);
      if (value == null && !rule.required) continue;
      const ids = rule.multivalued ? value : [value];
      if (!Array.isArray(ids) || (rule.required && !ids.length) ||
          ids.some(id => index.get(id)?.type !== rule.range)) {
        throw Error('Invalid reference ' + row.id + '.' + key);
      }
    }
  }
  const checked = new Set<string>();
  function visit(id: string, path: Set<string>) {
    if (path.has(id)) throw Error('Circular reference ' + id);
    if (checked.has(id)) return;
    const row = index.get(id)!;
    path.add(id);
    if (row.type === 'Goal') for (const next of row.parents || []) visit(next, path);
    if (row.supersedes) visit(row.supersedes, path);
    path.delete(id);
    checked.add(id);
  }
  for (const id of index.keys()) visit(id, new Set());
}

// Return only links to records visible now and known on the requested day.
export function snapshot(records: Row[], day: string, scopes: string[]): Row[] {
  const visible = records.filter(r => scopes.includes(r.scope) && r.effective <= day && r.recorded <= day);
  const ids = new Set(visible.map(r => r.id));
  return visible.filter(row => row.type !== 'AreaInitiative' ||
    (ids.has(row.area) && ids.has(row.initiative))).map(row => {
    const copy = {...row};
    for (const [key, rule] of Object.entries(classes[row.type].attributes || {})) {
      const link = Reflect.get(row, key);
      if (rule.multivalued) Reflect.set(copy, key, (link ?? []).filter((id: string) => ids.has(id)));
      else if (!ids.has(link)) Reflect.deleteProperty(copy, key);
    }
    return copy;
  });
}

function outstanding(c: Row<'Commitment'>, day: string, cutoff: string): c is Row<'Commitment'> & {due: string} {
  return c.state === 'accepted' && !!c.due && c.due <= cutoff && (!c.completed || c.completed > day);
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Input is one scoped snapshot at day. Only the due cutoff moves to Sunday.
export function workspace(rows: Row[], day: string, filter: {areaId?: string; unassigned?: boolean} = {}) {
  const named = ({id, label}: Row) => ({id, label});
  const byName = (a: ReturnType<typeof named>, b: ReturnType<typeof named>) =>
    compare(a.label, b.label) || compare(a.id, b.id);
  const areas = rows.filter(r => r.type === 'Area').map(named).sort(byName);
  const memberships = new Map<string, Row<'AreaInitiative'>[]>();
  for (const row of rows) {
    if (row.type !== 'AreaInitiative') continue;
    const links = memberships.get(row.initiative) ?? [];
    links.push(row);
    memberships.set(row.initiative, links);
  }
  const selected = new Map<string, {goalIds: string[]; areaIds: string[]}>();
  const projects = rows.filter(r => r.type === 'Initiative').flatMap(project => {
    const links = (memberships.get(project.id) ?? []).sort((a, b) => compare(a.area, b.area));
    const areaIds = links.map(link => link.area);
    if ((filter.unassigned && links.length) || (filter.areaId && !areaIds.includes(filter.areaId))) return [];
    selected.set(project.id, {goalIds: project.goals, areaIds});
    return [{...named(project), areaIds, linkIds: links.map(link => link.id)}];
  }).sort(byName);

  function work(mode: 'today' | 'week') {
    const end = new Date(day + 'T00:00:00Z');
    if (mode === 'week') end.setUTCDate(end.getUTCDate() + (7 - end.getUTCDay()) % 7);
    const cutoff = end.getUTCFullYear() > 9999 ? '9999-12-31' : end.toISOString().slice(0, 10);
    // Each commitment has one identity and one project, regardless of link count.
    return rows.flatMap(row => {
      if (row.type !== 'Commitment' || !outstanding(row, day, cutoff)) return [];
      const project = selected.get(row.initiative);
      if (!project) return [];
      const dueStatus: 'overdue' | 'today' | 'upcoming' =
        row.due < day ? 'overdue' : row.due === day ? 'today' : 'upcoming';
      return [{...named(row), ...project, initiative: row.initiative, due: row.due, dueStatus} as const];
    }).sort((a, b) => compare(a.due, b.due) || compare(a.id, b.id));
  }
  return {areas, projects, work};
}

function income(records: Row[], day: string, year: number, currency: string, milestones: Row<'Milestone'>[]) {
  const selected = records.filter((r): r is Row<'Observation'> => r.type === 'Observation' && r.metric === 'gross' &&
    r.subject === 'owner' && r.year === year && r.currency === currency);
  const issues = new Set<string>();
  const coverage = selected[0];
  if (selected.length !== 1 || coverage.coverage !== 'complete' || day <= year + '-12-31') {
    issues.add('Missing or incomplete annual coverage');
  } else if (!coverage.validThrough || coverage.validThrough < day) issues.add('Stale annual coverage');

  const receipts = new Map<string, Row<'IncomeEvent'>[]>();
  const categories = ['owner pay', 'distribution', 'wages', 'investment'];
  for (const row of records) {
    if (row.type !== 'IncomeEvent' || row.recipient !== 'owner' || !row.actual ||
        !row.effective.startsWith(year + '-') || !categories.includes(row.category)) continue;
    if (!row.payment) {
      issues.add('Unresolved payment identity');
      continue;
    }
    const group = receipts.get(row.payment) || [];
    group.push(row);
    receipts.set(row.payment, group);
  }
  const inputs = [];
  let total = 0, business = 0, wages = 0;
  for (const group of receipts.values()) {
    const row = group[0];
    if (group.some(r => r.currency !== currency)) {
      issues.add('Incompatible currency');
    } else if (row.amount === null || !Number.isSafeInteger(row.amount) || group.some(r =>
      r.amount !== row.amount || r.category !== row.category || r.effective !== row.effective)) {
      issues.add('Unresolved payment amount or classification');
    } else {
      inputs.push({payment: row.payment, amount: row.amount, category: row.category, sources: group.map(r => r.source)});
      total += row.amount;
      if (['owner pay', 'distribution'].includes(row.category)) business += row.amount;
      if (row.category === 'wages') wages += row.amount;
    }
  }
  if (!receipts.size && !coverage?.verifiedZero) issues.add('No verified receipts or zero balance');
  const known = issues.size === 0;
  const compare = (target: number, actual: number) => known ? {
    gap: Math.max(0, target - actual), surplus: Math.max(0, actual - target)
  } : null;
  return {year, currency, coverage, inputs, issues: [...issues], subtotal: inputs.length ? total : null,
    total: known ? total : null, business: known ? business : null, withoutWages: known ? total - wages : null,
    share: known && total > 0 ? business / total : null,
    milestones: milestones.map(m => ({...m, total: compare(m.value, total), business: compare(m.value, business)}))};
}

function comparison(scenario: Row<'Scenario'>, criteria: Row<'Criterion'>[], evidence: Row<'Evidence'>[]) {
  const groups = new Map<string, number>();
  for (const account of scenario.accounts || []) {
    if (!account.control || !finite(account.annual)) continue;
    groups.set(account.control, (groups.get(account.control) || 0) + account.annual);
  }
  const loss = scenario.accounts?.length && scenario.accounts.every(a => a.control && Number.isFinite(a.annual))
    ? Math.max(...groups.values()) : null;
  const margin = scenario.revenue !== undefined && scenario.revenue > 0 && finite(scenario.netProfit)
    ? scenario.netProfit / scenario.revenue : null;
  const screens = criteria.filter(c => c.strategies.includes(scenario.strategy)).map(c => ({
    ...c, meets: margin === null ? null : margin >= c.minimum
  }));
  const direct = evidence.filter(e => e.scenario === scenario.id);
  const proven = (kind: string) => direct.some(e => e.kind === kind && e.verified && e.relation === 'supports');
  return {...scenario, margin, screens, excluded: screens.some(c => c.confirmed && c.meets === false),
    largestGroupLoss: loss, cashAfterLoss: loss !== null && finite(scenario.cashAfterDebt)
      ? scenario.cashAfterDebt - loss : null,
    evidence: direct, started: proven('start'), paid: proven('payment'), renewed: proven('renewal')};
}

function lookup(index: Map<string, Row>) {
  return <K extends Kind>(id: string, kind: K): Row<K> | undefined => {
    const row = index.get(id);
    return row?.type === kind ? row as Row<K> : undefined;
  };
}

export function review(records: Row[], day: string, {scopes = ['personal'], year = 2025, currency = 'USD',
  goal = 'income', opportunity = 'forecast', horizonMonths = 12} = {}) {
  const rows = snapshot(records, day, scopes);
  const index = new Map(rows.map(r => [r.id, r]));
  const type = <K extends Kind>(name: K) => rows.filter((r): r is Extract<Row, { type: K }> => r.type === name);
  const linked = lookup(index);
  const replaced = new Set(rows.map(r => r.supersedes));
  const current = (r: Row) => !replaced.has(r.id);
  const goals = type('Goal').map(g => ({...g,
    supporting: type('Goal').filter(s => s.parents?.includes(g.id)).map(s => s.id),
    initiatives: type('Initiative').filter(i => i.goals.includes(g.id)).map(i => i.id),
    milestones: type('Milestone').filter(m => current(m) && m.goal === g.id)}));
  const work = type('Commitment').flatMap(c => {
    const initiative = linked(c.initiative, 'Initiative');
    return initiative ? [{...c, goals: initiative.goals.map(id => index.get(id)!.label)}] : [];
  });
  const due = work.filter(c => outstanding(c, day, day));
  const reviews = type('Decision').filter(d => current(d) && d.review && d.review <= day);
  const milestones = type('Milestone').filter(m => current(m) && m.goal === goal &&
    m.confirmed && linked(m.metric, 'Metric')?.unit === currency && m.metric === 'gross');
  const evidence = type('Evidence');
  const routes = type('Scenario').filter(s => s.opportunity === opportunity && s.goal === goal &&
    s.currency === currency && s.horizonMonths === horizonMonths && s.scopeOfEstimate === 'one operator');
  const scenarios = routes.map(s => comparison(s, type('Criterion').filter(c =>
    current(c) && (s.criteria.includes(c.id) || c.supersedes !== undefined && s.criteria.includes(c.supersedes))), evidence));
  const skills = type('Skill').map(skill => {
    const uses = (r: {skills: string[]}) => r.skills.includes(skill.id);
    return {...skill, roles: type('Role').filter(uses), scenarios: routes.filter(uses).map(s => s.id),
      study: type('LearningActivity').filter(uses), application: type('WorkSample').filter(uses)};
  });
  const history = type('Decision').sort((a,b) => a.effective.localeCompare(b.effective)).map(d => {
    const atChoice = new Map(snapshot(records, d.recorded, scopes).map(r => [r.id, r]));
    const then = lookup(atChoice);
    const outcomes = type('Outcome').filter(o => o.decision === d.id || d.outcomes?.includes(o.id)).map(o => {
      const measurements = o.observations.map(id => linked(id, 'Observation')!);
      const hours = measurements.find(m => m.metric === 'effort')?.value;
      const estimate = then(o.decision, 'Decision')?.expectedHours;
      return {...o, measurements, overrun: finite(hours) && finite(estimate) ? hours - estimate : null};
    });
    return {...then(d.id, 'Decision'), milestone: then(d.milestone, 'Milestone'),
      alternatives: d.alternatives.map(id => then(id, 'Scenario')).filter(r => r !== undefined),
      evidence: (d.evidence ?? []).map(id => then(id, 'Evidence')).filter(r => r !== undefined),
      criteria: d.criteria.map(id => then(id, 'Criterion')).filter(r => r !== undefined), outcomes};
  });
  return {day, goals, due, reviews, options: work.filter(c => c.state === 'suggested'),
    income: income(rows, day, year, currency, milestones), organizations: type('Organization'),
    opportunity: linked(opportunity, 'Opportunity'), findings: evidence.filter(e => e.opportunity === opportunity),
    scenarios, skills, history};
}

if (import.meta.main) {
  const records = studio();
  validate(records);
  console.log(JSON.stringify(review(records, process.argv[2] || '2026-01-05'), null, 2));
}
