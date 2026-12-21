// Synthetic, whole-dollar example. Dates are local civil dates, not UTC instants.
import type { Attributes, Kind, Row } from './records.ts';

export default function studio() {
  const records: Row[] = [];
  function add<K extends Kind>(type: K, id: string, label: string, fields: Attributes<K>, date = '2025-01-01', source = 'notes') {
    records.push({type, id, label, effective: date, recorded: date, source: source + '/' + id,
      scope: 'personal', ...fields} as Row);
  }
  add('Goal', 'security', 'Financial security', {});
  add('Goal', 'income', 'Replace employment income', {parents: ['security']});
  add('Goal', 'lead', 'Develop executive skills', {});
  add('Metric', 'gross', 'Annual gross personal receipts', {unit: 'USD', rule: 'sum distinct payments'});
  for (const [tier, value] of [['minimum', 90000], ['target', 150000], ['aspiration', 300000]] as const) {
    add('Milestone', tier, tier, {goal: 'income', metric: 'gross', value, confirmed: true,
      window: '2028–2030 (provisional)', deadline: null}, '2025-01-01', 'owner');
  }
  add('Milestone', 'target2', 'target', {goal: 'income', metric: 'gross', value: 160000,
    supersedes: 'target', confirmed: true, rationale: 'Allow for a second operator.'}, '2026-01-08', 'owner');
  add('Initiative', 'studio', 'Test a forecasting studio', {goals: ['income', 'lead']});
  add('Commitment', 'interview', 'Interview a buyer', {initiative: 'studio', state: 'accepted',
    due: '2026-01-05', completed: '2026-01-06'}, '2026-01-02', 'tasks');
  add('Commitment', 'prep', 'Prepare questions', {initiative: 'studio', state: 'accepted',
    due: '2026-01-04', completed: '2026-01-04'}, '2026-01-02', 'tasks');
  add('Commitment', 'course', 'Explore a pricing course', {initiative: 'studio', state: 'suggested',
    suggested: '2026-01-05'}, '2026-01-02');
  add('Organization', 'employer', 'North Studio', {}, '2025-01-01', 'roles');
  add('Organization', 'practice', 'North Studio', {}, '2025-01-01', 'deals');
  add('Observation', 'annual', 'Reconciled personal payments', {metric: 'gross', subject: 'owner',
    year: 2025, currency: 'USD', coverage: 'complete', validThrough: '2026-03-31'}, '2026-01-02', 'ledger');
  for (const [id, category, amount, payment] of [
    ['pay', 'owner pay', 60000, 'p1'], ['draw', 'distribution', 18000, 'p2'],
    ['match', 'distribution', 18000, 'p2'], ['job', 'wages', 25000, 'p3'],
    ['fund', 'investment', 7000, 'p4'], ['retained', 'retained profit', 12000, 'p5'],
    ['sales', 'revenue', 220000, 'p6']
  ] as const) {
    add('IncomeEvent', id, category, {category, amount, payment, recipient: 'owner',
      currency: 'USD', actual: true, recorded: '2026-01-02'}, '2025-12-30', id === 'match' ? 'bank' : 'ledger');
  }
  add('Opportunity', 'forecast', 'Reduce excess inventory for small retailers',
    {goals: ['income'], status: 'research', evidenceLevel: 'desk research'}, '2025-12-15', 'ideas');
  add('Criterion', 'floor', 'Original margin screen', {minimum: 0.20, confirmed: true,
    strategies: ['acquire'], authority: 'original assessment'}, '2025-12-01', 'screen');
  add('Criterion', 'draft', 'Proposed margin floor', {minimum: 0.15, confirmed: false,
    strategies: ['build', 'acquire', 'service'], authority: 'preference'}, '2026-01-02');
  add('Criterion', 'revised', 'Revised proposal', {minimum: 0.12, confirmed: false,
    strategies: ['build', 'acquire', 'service'], supersedes: 'draft', rationale: 'Test operator cost first.'},
    '2026-01-08', 'owner');
  add('Skill', 'demand', 'Demand forecasting', {demonstration: 'Forecast weekly unit sales'});
  add('Role', 'ops', 'Operations lead', {organization: 'employer', skills: ['demand'],
    status: 'exploring', requirement: 'Produce a weekly forecast'});
  add('LearningActivity', 'lesson', 'Seasonality lesson', {skills: ['demand'], state: 'completed'}, '2026-01-03');
  const common = {opportunity: 'forecast', horizonMonths: 12, currency: 'USD', skills: ['demand'],
    goal: 'income', criteria: ['draft'], scopeOfEstimate: 'one operator'};
  add('Scenario', 'build', 'Build a prototype', {...common, strategy: 'build', buyers: 1,
    capital: 600, testCost: 600, hoursPerWeek: 12, coverage: 'Remote, no backup', ownerIncome: 24000,
    missing: ['repeat orders', 'absence cover'], next: 'Ask the anchor buyer to trial a prototype.'});
  add('Scenario', 'buy', 'Acquire a practice', {...common, strategy: 'acquire', organization: 'practice',
    criteria: ['floor', 'draft'], capital: 45000, hoursPerWeek: 24, coverage: 'Local manager, relief unverified',
    ownerIncome: 72000, revenue: 300000, netProfit: 63000, cashAfterDebt: 48000,
    accounts: [{control: 'A', annual: 40000}, {control: 'A', annual: 30000}, {control: 'B', annual: 25000}],
    missing: ['transferable contracts', 'relief cost'], next: 'Verify transfer and cancellation rights.'});
  add('Scenario', 'pilot', 'Offer a forecasting service', {...common, strategy: 'service', stage: 'draft',
    capital: 0, hoursPerWeek: 4, coverage: 'Owner delivers remotely', ownerIncome: null,
    missing: ['willingness to pay'], next: 'Quote a fee that covers delivery time.'});
  add('Evidence', 'filing', 'Checked filing excerpt', {organization: 'employer', opportunity: 'forecast',
    kind: 'filing', verified: true, claim: 'The issuer disclosed excess inventory.', relation: 'supports',
    relevance: 'Similar inventory problem', version: '1'}, '2025-12-20', 'filings');
  add('Evidence', 'restricted', 'Private contract', {organization: 'employer', scenario: 'buy', scope: 'deal',
    claim: 'Restricted diligence example', relation: 'context', kind: 'contract'}, '2026-01-03', 'deals');
  add('Decision', 'test', 'Test the service', {goals: ['income','lead'], alternatives: ['build','buy','pilot'],
    chosen: 'pilot', criteria: ['floor','draft'], milestone: 'target', evidence: ['filing'],
    expectedHours: 4, rationale: 'Test delivery effort before investing.', review: '2026-01-09'}, '2026-01-05', 'owner');
  add('Metric', 'effort', 'Delivery hours', {unit: 'hours', rule: 'elapsed work'});
  add('Observation', 'delivery', 'Delivery time', {metric: 'effort', subject: 'pilot', value: 7}, '2026-01-07', 'timer');
  add('Outcome', 'result', 'Delivery took longer', {decision: 'test', observations: ['delivery'],
    limitation: 'Forecast accuracy and payment remain unknown.'}, '2026-01-07');
  add('WorkSample', 'forecastSheet', 'Weekly demand forecast', {initiative: 'studio', skills: ['demand'],
    activity: 'lesson', outcomes: ['result'], assessment: 'Applied, accuracy unmeasured'}, '2026-01-07', 'portfolio');
  add('Decision', 'pause', 'Pause the service', {goals: ['income'], alternatives: ['pilot'],
    supersedes: 'test', milestone: 'target2', criteria: ['revised'], outcomes: ['result'],
    rationale: 'Seven hours exceeds the estimate. Recheck pricing before another delivery.'}, '2026-01-09', 'owner');
  return records;
}

// Optional additions for Workspace tests. The original studio starts unassigned.
export function studioAreas(): Row[] {
  const common = { effective: '2026-01-03', recorded: '2026-01-03', scope: 'personal', source: 'studio' };
  return [
    { ...common, type: 'Area', id: 'business', label: 'Business' },
    { ...common, type: 'Area', id: 'finance', label: 'Finance' },
    { ...common, type: 'AreaInitiative', id: 'membership1', label: 'Membership', area: 'business', initiative: 'studio' },
    { ...common, type: 'AreaInitiative', id: 'membership2', label: 'Membership', area: 'finance', initiative: 'studio' },
  ];
}
