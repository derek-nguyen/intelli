import { test } from 'node:test';
import assert from 'node:assert/strict';
import studio, { studioAreas } from '../ontology/studio.ts';
import { review, snapshot, validate, workspace } from '../ontology/review.ts';
import type { Kind, Row } from '../ontology/records.ts';

const monday = '2026-01-05';
function byId<T extends {id: string}>(rows: T[], id: string) {
  const row = rows.find(row => row.id === id);
  assert.ok(row, id);
  return row;
}
function fixture<K extends Kind>(rows: Row[], type: K, id: string) {
  const row = byId(rows, id);
  assert.equal(row.type, type);
  return row as Row<K>;
}

test('typed references, distinct identities, shared goals and local deadlines', () => {
  const rows = studio();
  validate(rows);
  assert.throws(() => validate([...rows, rows[0]]), /Duplicate/);
  assert.throws(() => validate(rows.filter(r => r.id !== 'studio')), /Invalid reference/);
  fixture(rows, 'Commitment', 'interview').initiative = 'income';
  assert.throws(() => validate(rows), /Invalid reference/);
  fixture(rows, 'Commitment', 'interview').initiative = 'studio';
  fixture(rows, 'Goal', 'security').parents = ['income'];
  assert.throws(() => validate(rows), /Circular/);
  const r = review(studio(), monday);
  assert.deepEqual(r.organizations.map(o => o.label), ['North Studio', 'North Studio']);
  assert.notEqual(r.skills[0].roles[0].organization, byId(r.scenarios, 'buy').organization);
  assert.deepEqual(byId(r.goals, 'security').supporting, ['income']);
  assert.deepEqual(byId(r.goals, 'lead').initiatives, ['studio']);
  assert.deepEqual(r.due.map(c => c.id), ['interview']);
  assert.deepEqual(r.due[0].goals, ['Replace employment income', 'Develop executive skills']);
  assert.equal(r.due[0].due, monday);
  assert.deepEqual(r.options.map(c => c.id), ['course']);
  assert.equal(review(studio(), '2026-01-06').due.length, 0);
  assert.equal(review(studio(), '2026-01-09').reviews.length, 0);
  const pending = review(studio().filter(r => r.id !== 'pause'), '2026-01-09');
  assert.equal(pending.reviews[0].id, 'test');
});

test('access filtering precedes links, comparisons, aggregates and historical reviews', () => {
  const rows = studio();
  const baseline = review(rows.filter(r => r.scope === 'personal'), '2026-01-10');
  fixture(rows, 'Decision', 'test').evidence!.push('restricted');
  rows.push({...fixture(rows, 'IncomeEvent', 'draw'), id: 'hidden', scope: 'deal', amount: 2});
  assert.deepEqual(review(rows, '2026-01-10'), baseline);
  const full = review(rows, '2026-01-10', {scopes: ['personal', 'deal']});
  assert.equal(full.history[0].evidence.length, 2);
  assert.equal(full.income.total, null);
  assert.deepEqual(review(rows, '2026-01-10'), baseline);
});

test('annual receipts, duplicate provenance, independent milestones and planning window', () => {
  const r = review(studio(), monday).income;
  assert.equal(r.total, 110000);
  assert.equal(r.business, 78000);
  assert.equal(r.share, 78000 / 110000);
  assert.equal(r.withoutWages, 85000);
  assert.equal(r.inputs[1].sources.length, 2);
  assert.deepEqual(r.milestones.map(m => m.business?.gap), [12000,72000,222000]);
  assert.equal(r.milestones[0].total?.surplus, 20000);
  assert.equal(r.milestones[0].deadline, null);
  assert.match(r.milestones[0].window!, /provisional/);
});

test('unknown, partial, stale, conflicting or unsupported payments cannot establish progress', () => {
  for (const [id, change, reason] of [
    ['annual', {coverage:'partial'}, /incomplete/], ['annual', {validThrough:'2026-01-03'}, /Stale/],
    ['match', {amount:18001}, /Unresolved/], ['pay', {amount:null}, /Unresolved/],
    ['draw', {currency:'EUR'}, /currency/], ['job', {payment:null}, /identity/]
  ] as const) {
    const rows = studio();
    Object.assign(byId(rows,id), change);
    const r = review(rows,monday).income;
    assert.match(r.issues.join(), reason);
    assert.equal(r.total, null);
    assert.equal(r.business, null);
    assert.equal(r.milestones[0].business, null);
    assert.ok(r.subtotal !== null && r.subtotal > 0);
  }
  const rows = studio().filter(r => !['match','job','fund'].includes(r.id));
  fixture(rows, 'IncomeEvent', 'pay').actual = false;
  fixture(rows, 'IncomeEvent', 'draw').effective = '2024-12-30';
  const missing = review(rows.filter(r => r.id !== 'annual'), monday).income;
  assert.equal(missing.total, null);
  assert.equal(missing.subtotal, null);
  assert.equal(review(rows, monday).income.total, null);
  fixture(rows, 'Observation', 'annual').verifiedZero = true;
  const zero = review(rows, monday).income;
  assert.equal(zero.total, 0);
  assert.equal(zero.share, null);
});

test('same horizon, control groups, missing loss, provisional and binding criteria', () => {
  const rows = studio();
  fixture(rows, 'Scenario', 'buy').netProfit = 30000;
  const [build,buy,pilot] = review(rows, monday).scenarios;
  assert.equal(build.buyers, 1);
  assert.equal(build.testCost, 600);
  assert.equal(build.excluded, false);
  assert.equal(buy.capital, 45000);
  assert.equal(buy.largestGroupLoss, 70000);
  assert.equal(buy.cashAfterLoss, -22000);
  assert.equal(buy.excluded, true);
  assert.equal(buy.screens[1].confirmed, false);
  for (const s of [build,buy,pilot]) assert.ok(s.coverage && s.hoursPerWeek && s.missing.length && s.next);
  fixture(rows, 'Criterion', 'floor').confirmed = false;
  fixture(rows, 'Scenario', 'buy').accounts![0].annual = null;
  fixture(rows, 'Scenario', 'pilot').horizonMonths = 24;
  const routes = review(rows,monday).scenarios;
  assert.equal(routes.length, 2);
  assert.equal(routes[1].excluded, false);
  assert.equal(routes[1].cashAfterLoss, null);
});

test('filing evidence and a draft do not prove demand, payment is offer-specific', () => {
  const rows = studio();
  const r = review(rows,monday);
  assert.ok(r.findings[0].verified && r.findings[0].claim && r.findings[0].relevance);
  assert.equal(r.opportunity?.evidenceLevel, 'desk research');
  assert.equal(r.scenarios[2].stage, 'draft');
  assert.ok(r.scenarios.every(s => !s.started && !s.paid && !s.renewed));
  rows.push({...r.findings[0], id:'receipt', kind:'payment', scenario:'build', source:'sales/1'});
  assert.deepEqual(review(rows,monday).scenarios.map(s => s.paid), [true,false,false]);
});

test('study, application, measured effort and later revisions remain separate', () => {
  const rows = studio();
  const first = review(rows, monday);
  const skill = first.skills[0];
  assert.equal(skill.roles[0].status, 'exploring');
  assert.ok(skill.scenarios.includes('pilot'));
  assert.equal(skill.study[0].state, 'completed');
  assert.deepEqual(skill.application, []);
  assert.deepEqual(first.history[0].outcomes, []);
  const last = review(rows, '2026-01-09');
  const [test, pause] = last.history;
  assert.equal(last.skills[0].application.length, 1);
  assert.equal(last.skills[0].application[0].outcomes[0], test.outcomes[0].id);
  assert.equal(test.expectedHours, 4);
  assert.equal(test.outcomes[0].measurements[0].value, 7);
  assert.equal(test.outcomes[0].overrun, 3);
  assert.equal(test.milestone?.value, 150000);
  assert.equal(pause.milestone?.value, 160000);
  assert.equal(test.criteria[1].minimum, 0.15);
  assert.equal(pause.criteria[0].minimum, 0.12);
  assert.equal(pause.supersedes, test.id);
  assert.equal(test.alternatives.length, 3);
  assert.equal(last.scenarios[2].paid, false);
  fixture(rows, 'Milestone', 'target2').effective = '2026-01-01';
  assert.equal(review(rows,monday).income.milestones[1].value, 150000);
});

test('area identity and membership leave project and goal links intact', () => {
  const rows = [...studio(), ...studioAreas()];
  fixture(rows, 'Area', 'business').label = 'Finance';
  validate(rows);
  const link = fixture(rows, 'AreaInitiative', 'membership1');
  assert.throws(() => validate([...rows, {...link, id: 'copy'}]), /Duplicate/);
  for (const patch of [{area: 'income'}, {initiative: 'finance'}, {area: 'absent'}, {initiative: 'absent'}])
    assert.throws(() => validate([...rows, {...link, id: 'other', ...patch}]), /Invalid reference/);
  const visible = snapshot(rows, monday, ['personal']);
  const view = workspace(visible, monday);
  assert.deepEqual(view.areas.map(a => a.id), ['business', 'finance']);
  assert.deepEqual(view.projects[0].linkIds, ['membership1', 'membership2']);
  for (const {id} of view.areas) {
    const work = workspace(visible, monday, {areaId: id}).work('today');
    assert.deepEqual(work, view.work('week'));
    assert.deepEqual(work.map(w => [w.id, w.initiative, w.goalIds]), [['interview', 'studio', ['income', 'lead']]]);
  }
  assert.deepEqual(review(rows, monday), review(studio(), monday));
});

test('both date bounds and each scope apply before membership and work selection', () => {
  for (const id of ['finance', 'membership2', 'studio', 'interview', 'lead']) {
    for (const patch of [{scope: 'deal'}, {effective: '2026-01-06'}, {recorded: '2026-01-06'}]) {
      const rows = [...studio(), ...studioAreas().filter(r => r.id !== 'membership1')];
      Object.assign(byId(rows, id), patch);
      const visible = snapshot(rows, monday, ['personal']);
      const view = workspace(visible, monday);
      if (id === 'lead') assert.deepEqual(view.work('today')[0].goalIds, ['income']);
      else if (id === 'interview' || id === 'studio') assert.deepEqual(view.work('week'), []);
      else assert.equal(workspace(visible, monday, {unassigned: true}).work('today').length, 1);
      if (['finance', 'membership2', 'studio'].includes(id)) assert.ok(!visible.some(r => r.id === 'membership2'));
      const next = workspace(snapshot(rows, '2026-01-06', ['personal', 'deal']), '2026-01-06');
      assert.deepEqual(next.projects[0].areaIds, ['finance']);
      assert.deepEqual(next.work('week'), []);
    }
  }
});

test('week includes older open work through Sunday, with completion evaluated on the snapshot day', () => {
  const rows: Row[] = studio().filter(r => r.type !== 'Commitment');
  const dates = ['2025-12-28', '2025-12-29', '2026-01-01', '2026-01-04', '2026-01-05'];
  const task = {type: 'Commitment', label: 'Task', effective: '2025-01-01', recorded: '2025-01-01',
    source: 'test', scope: 'personal', initiative: 'studio', state: 'accepted'} as const;
  for (const due of [...dates].reverse()) rows.push({...task, id: due, due});
  rows.push({...task, id: 'undated'}, {...task, id: 'idea', state: 'suggested', due: dates[0]},
    {...task, id: 'done', completed: dates[1], due: dates[0]});
  const at = (day: string) => workspace(snapshot(rows, day, ['personal']), day);
  for (const day of dates.slice(1, 4)) assert.deepEqual(at(day).work('week').map(w => w.id), dates.slice(0, 4));
  assert.deepEqual(at(dates[2]).work('week').map(w => w.dueStatus), ['overdue', 'overdue', 'today', 'upcoming']);
  assert.deepEqual(at(dates[2]).work('today').map(w => w.id), dates.slice(0, 3));
});
