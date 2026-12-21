import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  eligible,
  canRepair,
  approval,
  dashboard,
  scope,
  verified,
  checkPaths,
  type Brief,
} from '../scripts/factory.ts';

const actor = { login: 'derek-nguyen' };
const start = '2026-01-01T00:00:00Z';
const event = {
  id: '1',
  __typename: 'LabeledEvent',
  actor,
  label: { name: 'factory:ready' },
  createdAt: start,
};
const issue: Brief = {
  number: 42,
  title: 'docs: improve navigation',
  body: 'Files: README.md\n## Task\nAdd links\n## Acceptance\nLinks work',
  author: actor,
  editor: null,
  lastEditedAt: null,
  state: 'OPEN',
  timelineItems: { nodes: [event] },
};
const job = {
  issue: 42,
  key: approval(issue)!,
  phase: 'running' as const,
  started: start,
  branch: 'test',
  base: 'base',
  run: 'test',
};
const run = {
  id: 'test',
  workflow_name: 'intelli',
  status: 'completed',
  completed_outcome: 'verified',
  working_path: '/test',
  checkout_baseline: { commit: 'base' },
  metadata: { inputs: { mode: 'implement', task: issue.title + '\n\n' + issue.body } },
  terminal_record: {
    nodes: ['prepare', 'work', 'checks', 'review', 'handoff'].map((node_id) => ({
      node_id,
      state: 'completed',
    })),
  },
};
test('only the owner can approve an unchanged open issue and one label event identifies one approval', () => {
  assert.ok(approval(issue));
  assert.equal(approval({ ...issue, author: { login: 'visitor' } }), undefined);
  assert.equal(approval({ ...issue, state: 'CLOSED' }), undefined);
  assert.equal(approval({ ...issue, timelineItems: { nodes: [{ ...event, actor: null }] } }), undefined);
  assert.equal(
    approval({ ...issue, timelineItems: { nodes: [event, { ...event, __typename: 'UnlabeledEvent' }] } }),
    undefined,
  );
  assert.equal(approval({ ...issue, editor: actor, lastEditedAt: start }), undefined);
  assert.notEqual(approval({ ...issue, timelineItems: { nodes: [{ ...event, id: '2' }] } }), job.key);
  assert.notEqual(approval({ ...issue, body: issue.body + ' changed' }), job.key);
});
test('restrict publication to explicitly approved regular text files', () => {
  assert.deepEqual(scope(issue), ['README.md']);
  for (const path of [
    '../outside',
    'deploy/api.Dockerfile',
    '.github/workflows/x.yml',
    'scripts/factory.ts',
    '*',
    'package.json',
  ]) {
    assert.equal(scope({ ...issue, body: issue.body.replace('README.md', path) }), undefined);
  }
  assert.equal(scope({ ...issue, body: 'Files: README.md' }), undefined);
  assert.equal(scope({ ...issue, body: issue.body.replace('Add links', '<!-- fill me in -->') }), undefined);
  assert.deepEqual(scope({ ...issue, body: issue.body.replaceAll('\n', '\r\n') }), ['README.md']);
  const change = ':100644 100644 a001100 b002200 M\0README.md\0';
  checkPaths(change, ['README.md']);
  for (const raw of [
    change.replace('README', 'other'),
    change.replace('README.md', 'README.md '),
    change.replace('README.md', 'README.md\t'),
    change.replace('README.md', 'README.md\n'),
    change.slice(0, -1),
    change.replace('100644', '120000'),
    change + ':000000 100644 0000000 abcdef0 A\0other.ts\0',
    '',
  ]) {
    assert.throws(() => checkPaths(raw, ['README.md']));
  }
});
test('completed runs require the exact scope and base, a verified outcome and all five steps', () => {
  assert.equal(verified(job, issue, run), true);
  for (const change of [
    { completed_outcome: 'blocked' },
    { completed_outcome: 'needs_changes' },
    { status: 'running' },
    { id: 'other' },
    { terminal_record: { nodes: [] } },
    { checkout_baseline: { commit: 'elsewhere' } },
  ]) {
    assert.ok(!verified(job, issue, { ...run, ...change }));
  }
  assert.ok(!verified(job, { ...issue, title: 'docs: changed title' }, run));
});
test('the dashboard reports the queue once and never prints issue text or private worker output', () => {
  const time = new Date(start);
  const body = dashboard([issue], [job], time, 'Checks');
  assert.match(body, /Last heartbeat 2026-01-01 00:00 UTC/);
  assert.match(body, /over 20 minutes old/);
  assert.match(body, /In progress \| #42/);
  assert.match(body, /Approved backlog \| —/);
  assert.doesNotMatch(body, /Add links|improve navigation/);
  assert.match(dashboard([issue], [], time, ''), /Approved backlog \| #42/);
  assert.match(dashboard([], [{ ...job, phase: 'blocked' }], time, ''), /Blocked \| #42/);
  assert.match(dashboard([], [{ ...job, phase: 'merged', merged: start, pr: 44 }], time, ''), /1 merged/);
});

test('duplicate scans do not replay a run or open a second draft', () => {
  assert.ok(eligible(issue, []));
  for (const phase of ['starting', 'running', 'merged', 'review', 'blocked', 'withdrawn'] as const)
    assert.ok(!eligible(issue, [{ ...job, phase }]));
  const retry = { ...issue, timelineItems: { nodes: [event, { ...event, id: 'new' }] } };
  assert.ok(eligible(retry, [{ ...job, phase: 'blocked' }]));
  assert.ok(!eligible(retry, [{ ...job, phase: 'review' }]));
  assert.ok(
    !approval({
      ...issue,
      timelineItems: { nodes: [event, { ...event, __typename: 'RenamedTitleEvent', label: null }] },
    }),
  );
});

test('a complete defect review allows one correction under the same approval', () => {
  const rejected = { ...run, completed_outcome: 'needs_changes' };
  assert.ok(canRepair(job, issue, rejected, [job]));
  for (const change of [
    { completed_outcome: 'blocked' }, { completed_outcome: 'verified' },
    { status: 'failed' }, { terminal_record: { nodes: [] } },
    { checkout_baseline: { commit: 'changed' } }, { id: 'another' },
    { metadata: { inputs: { ...run.metadata.inputs, task: 'different' } } },
  ]) assert.ok(!canRepair(job, issue, { ...rejected, ...change }, [job]));
  assert.ok(!canRepair(job, { ...issue, state: 'CLOSED' }, rejected, [job]));
  assert.ok(!canRepair(job, { ...issue, body: issue.body + ' edit' }, rejected, [job]));
  assert.ok(!canRepair({ ...job, pr: 1 }, issue, rejected, [job]));
  const repair = { ...job, run: 'second', repairOf: job.run };
  assert.ok(!canRepair(job, issue, rejected, [job, repair]));
  const corrected = { ...run, id: 'second',
    metadata: { inputs: { ...run.metadata.inputs, repair: job.run } } };
  assert.ok(!canRepair(repair, issue, { ...corrected, completed_outcome: 'needs_changes' }, [repair]));
  assert.ok(!verified(repair, issue, { ...run, id: 'second' }));
  assert.ok(verified(repair, issue, corrected));
});
