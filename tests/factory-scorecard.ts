import assert from 'node:assert/strict';
import { test } from 'node:test';
import { report, sampleAttempts, type Attempt } from '../scripts/factory-scorecard.ts';

const job: Attempt = {
  issue: 22,
  started: '2026-10-11T00:01:00Z',
  approved: '2026-10-11T00:00:00Z',
  opened: '2026-10-11T00:02:00Z',
  firstCIEnded: '2026-10-11T00:05:35Z',
  phase: 'review',
  pr: 23,
  firstCI: 'success',
  verified: true,
};
const costs = {
  hourlyUSD: 60,
  platformUSD: 5,
  maintenanceMinutes: 10,
  setupMinutes: 60,
  issues: { 22: { handsOnMinutes: 20, manualEstimateMinutes: 90, followUpFix: false } },
};
test('a green draft is not a delivery and the manual pilot is excluded from routine latency', () => {
  const result = report([{ ...job, issue: 16 }], costs);
  assert.match(result, /Operating cost per accepted issue \| —/);
  assert.match(result, /excluding setup \| — \(n=0\)/);
  assert.match(result, /2m 0s \| 5m 35s/);
});
test('retry is charged once per issue, counted as rework and cannot rescue first pass', () => {
  const result = report(
    [
      { ...job, phase: 'blocked', verified: false, firstCI: 'failure' },
      { ...job, phase: 'merged', accepted: true, merged: '2026-10-11T01:00:00Z' },
    ],
    costs,
  );
  assert.match(result, /Blocked attempts \/ repeat attempts \| 1 \/ 1/);
  assert.match(result, /First CI passed on first attempts with a result \| 0\/1/);
  assert.match(result, /Operating cost per accepted issue \| \$35.00/);
  assert.match(result, /before setup \| 60 min/);
});
test('unfinished work counts toward total effort and unknown costs are never treated as zero', () => {
  const result = report(
    [
      { ...job, accepted: true },
      { issue: 24, phase: 'running', started: job.started },
    ],
    costs,
  );
  assert.match(result, /Operating cost per accepted issue \| —/);
  assert.match(result, /before setup \| —/);
  assert.match(result, /excluding setup \| 5m 35s \(n=1\)/);
  assert.match(report([{ ...job, accepted: true }], { ...costs, platformUSD: null }), /accepted issue \| —/);
});
test('empty ledger has no estimated savings or success rate', () => {
  const result = report([], costs);
  assert.match(result, /First attempt verified by Archon \| —/);
  assert.match(result, /before setup \| —/);
  assert.doesNotMatch(result, /NaN|Infinity/);
});

test('sample keeps failed attempts and later retries without admitting old or eleventh issues', () => {
  const since = '2026-10-11T00:00:00Z';
  const fresh = Array.from({ length: 11 }, (_, k) => ({
    issue: k + 30,
    phase: 'blocked',
    started: job.started,
  }));
  const rows = sampleAttempts(
    [
      { ...job, started: '2026-10-10T23:59:59Z' },
      job,
      ...fresh,
      { ...fresh[0], started: '2026-10-12T00:00:00Z', phase: 'review' },
    ],
    since,
  );
  assert.deepEqual(
    rows.map((r) => r.issue),
    [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 30],
  );
  assert.match(report(rows, costs, since), /10\/10 distinct issues/);
  assert.match(report([], costs, since), /0\/10 distinct issues/);
});
