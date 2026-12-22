import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hash } from '../scripts/factory/canvas.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  prepareCommit,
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
  briefHash: hash(issue.title + '\n\n' + issue.body),
};
const evidence = {
  issue: 42,
  run: job.run,
  key: job.key,
  base: job.base,
  repairOf: null,
  probe: false,
  checks: ['scope', 'patch', 'independent-review'],
  verdict: 'verified' as const,
  review: 'No issues found',
  digest: hash('patch'),
  chunks: 1,
};
const run = {
  id: job.run,
  status: 'COMPLETED',
  started_at: start,
  completed_at: start,
  evidence,
  patch: 'patch',
  checked: evidence.digest,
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
test('the submitted patch, independent review, checked digest and approval must agree', () => {
  assert.equal(verified(job, issue, run), true);
  for (const change of [
    { patch: 'changed' },
    { checked: undefined },
    { evidence: undefined },
    { status: 'RUNNING' },
    { completed_at: null },
    { id: 'another' },
  ])
    assert.ok(!verified(job, issue, { ...run, ...change }));
  for (const change of [
    { verdict: 'blocked' as const },
    { verdict: 'needs_changes' as const },
    { key: 'changed' },
    { issue: 43 },
    { base: 'other' },
    { checks: [] },
    { digest: 'not reviewed' },
    { probe: true },
    { run: 'another' },
    { review: '  ' },
  ])
    assert.ok(!verified(job, issue, { ...run, evidence: { ...evidence, ...change } }));
  assert.ok(!verified(job, { ...issue, title: 'docs: edited' }, run));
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
  assert.match(dashboard([], [{ ...job, phase: 'blocked', closed: true }], time, ''), /Blocked \| —/);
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
  const rejected = { ...run, evidence: { ...evidence, verdict: 'needs_changes' as const } };
  assert.ok(canRepair(job, issue, rejected, [job]));
  for (const change of [
    { status: 'FAILED' },
    { id: 'another' },
    { checked: undefined },
    { patch: 'wrong patch' },
    { evidence },
  ])
    assert.ok(!canRepair(job, issue, { ...rejected, ...change }, [job]));
  assert.ok(!canRepair(job, { ...issue, state: 'CLOSED' }, rejected, [job]));
  assert.ok(!canRepair(job, { ...issue, body: issue.body + ' edit' }, rejected, [job]));
  assert.ok(!canRepair({ ...job, pr: 1 }, issue, rejected, [job]));
  const repair = { ...job, run: 'second', repairOf: job.run };
  assert.ok(!canRepair(job, issue, rejected, [job, repair]));
  const fixed = { ...run, id: 'second', evidence: { ...evidence, run: 'second', repairOf: job.run } };
  assert.ok(
    !canRepair(repair, issue, { ...fixed, evidence: { ...fixed.evidence, verdict: 'needs_changes' } }, [
      repair,
    ]),
  );
  assert.ok(!verified(repair, issue, { ...run, id: 'second' }));
  assert.ok(verified(repair, issue, fixed));
});

test('private index publishes only the approved patch, leaving staged and unstaged work alone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'factory-index-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  try {
    git('init', '--quiet');
    git('config', 'user.name', 'Local Test');
    git('config', 'user.email', 'test@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    writeFileSync(join(dir, 'README.md'), 'before\n');
    git('add', 'README.md');
    git('commit', '--quiet', '-m', 'docs: base');
    const base = git('rev-parse', 'HEAD');
    writeFileSync(join(dir, 'README.md'), 'staged\n');
    git('add', 'README.md');
    writeFileSync(join(dir, 'README.md'), 'unstaged\n');
    const patch =
      'diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n@@ -1 +1 @@\n-before\n+approved\n';
    assert.throws(() => prepareCommit(dir, base, 'docs: test', ['other.md'], patch), /Unexpected path/);
    const { head } = prepareCommit(dir, base, 'docs: test', ['README.md'], patch);
    assert.equal(git('show', head + ':README.md'), 'approved');
    assert.equal(git('rev-parse', head + '^'), base);
    assert.equal(git('rev-parse', 'HEAD'), base);
    assert.equal(git('show', ':README.md'), 'staged');
    assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), 'unstaged\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
