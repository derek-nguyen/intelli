import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare, context, identify, latest, poll, requested, run, waitForResult } from '../scripts/retrieval-ci.ts';
import { evaluate } from '../scripts/recall-score.ts';

const repo = { full_name: 'derek-nguyen/intelli' };
const pr = {
  number: 7, state: 'open', draft: true, user: { login: 'drifty-factory[bot]' },
  base: { ref: 'main', repo, sha: 'a'.repeat(40) },
  head: { ref: 'hermes/t-01234567', repo, sha: 'b'.repeat(40) },
};
const request = identify(pr);
const pins = { suite: 'sample', harness: 'harness', sizes: { development: 1, native: 1, fresh: 1, indirect: 1, validation: 2 } };
const questions = ['development', 'fresh', 'indirect'].map(suite =>
  ({ suite, scope: 'compiled', expected: [] as string[], terms: [] as string[], k: 1 }));
const rows = { nearby: questions.map(() => ({ ms: 2, hits: [] })) };
const receipt = { ...evaluate([], questions, rows, rows), ...request, kind: 'factory',
  suite: pins.suite, harness: pins.harness, baseline_retries: 0 };

function fixture(...replies: unknown[]) {
  const states: string[] = [], log: string[] = [], delays: number[] = [];
  const services: Parameters<typeof run>[1] = {
    current: async () => pr,
    impact: () => 'full',
    compare: async () => {
      const value = replies.shift();
      if (value instanceof Error) throw value;
      return value;
    },
    publish: async (r, state, message) => {
      assert.deepEqual(r, request);
      states.push(state);
      log.push(message);
    },
    pause: async ms => { delays.push(ms); },
    log: event => log.push(event),
  };
  return { services, states, log, delays, replies, start: () => run(request, services, pins) };
}

test('only open same-repository factory drafts with a pinned branch are eligible', () => {
  assert.equal(request.task, 't_01234567');
  for (const changed of [{ draft: false }, { state: 'closed' }, { user: { login: 'other' } },
    { head: { ...pr.head, repo: { full_name: 'owner/fork' } } },
    { head: { ...pr.head, ref: 'hermes/not-a-task' } }, { base: { ...pr.base, sha: 'main' } }]) {
    assert.throws(() => identify({ ...pr, ...changed }));
  }
});

test('only an active waiting job for this pair after sample success requests work', () => {
  const flow = { id: 8, head_branch: pr.head.ref, run_attempt: 1, event: 'pull_request', path: '.github/workflows/check.yml',
    status: 'in_progress', head_sha: request.head, pull_requests: [pr] };
  const jobs = [{ name: 'sample', conclusion: 'success', status: 'completed' },
    { name: 'retrieval', conclusion: null, status: 'in_progress',
      steps: [{ name: 'Wait for Intelli retrieval', status: 'in_progress' }] }];
  assert.ok(requested(flow, jobs, request));
  assert.ok(!requested({ ...flow, head_branch: 'hermes/t-99999999' }, jobs, request));
  const renamed = { ...pr, head: { ...pr.head, ref: 'hermes/t-99999999' } };
  assert.ok(!requested({ ...flow, pull_requests: [renamed] }, jobs, request));
  assert.ok(!requested({ ...flow, pull_requests: [pr, { ...pr, number: 8 }] }, jobs, request));
  assert.ok(!requested(flow, jobs, { ...request, base: 'c'.repeat(40) }));
  assert.ok(!requested({ ...flow, event: 'push' }, jobs, request));
  assert.ok(!requested(flow, jobs.slice(1), request));
  assert.ok(!requested(flow, [jobs[0], { ...jobs[1], steps: [] }], request));
});

test('ignore stale and wrong-publisher statuses, newest matching status wins', () => {
  const ok = { creator: { id: 44 }, state: 'success' as const, context: context(request) };
  assert.equal(latest([ok], { ...request, number: 8 }, 44), undefined);
  assert.equal(latest([ok], { ...request, task: 't_aaaa1111' }, 44), undefined);
  assert.equal(latest([ok], request, 45), undefined);
  assert.equal(latest([ok], { ...request, base: request.head }, 44), undefined);
  assert.equal(latest([{ ...ok, state: 'pending' }, ok], request, 44), 'pending');
});

test('standard and targeted changes require no private evaluation', async () => {
  for (const lane of ['standard', 'targeted'] as const) {
    const f = fixture(receipt);
    f.services.impact = () => lane;
    assert.equal(await f.start(), 'success');
    assert.deepEqual(f.states, ['pending', 'success']);
    assert.equal(f.replies.length, 1);
  }
});

test('retry only confirmed incomplete comparisons, preserving each reason', async () => {
  const pending = { error: 'candidate_incomplete' };
  const f = fixture(pending, { error: 'baseline_incomplete' }, receipt);
  assert.equal(await f.start(), 'success');
  assert.deepEqual(f.delays, [5000, 20000]);
  assert.equal(f.log.filter(event => event.includes('_incomplete')).length, 2);
  const exhausted = fixture(pending, pending, pending, pending, receipt);
  assert.equal(await exhausted.start(), 'error');
  assert.deepEqual(exhausted.delays, [5000, 20000, 60000]);
  assert.equal(exhausted.replies.length, 1);
});

test('regressions, malformed responses and unknown submissions cannot be retried into a pass', async () => {
  const regression = structuredClone(receipt);
  regression.regression = true;
  const group = regression.reports.nearby.development;
  group.lost = 1;
  group.after.passed = group.after.abstained = 0;
  const failed = fixture(regression, receipt);
  assert.equal(await failed.start(), 'failure');
  for (const reply of [new Error('private'), { error: 'candidate_incomplete', extra: 'private' },
    { ...receipt, base: request.head }, { ...receipt, suite: 'private' }, { ...receipt, kind: 'replay' }]) {
    const f = fixture(reply, receipt);
    assert.equal(await f.start(), 'error');
    assert.deepEqual(f.states, ['pending', 'error']);
    assert.doesNotMatch(f.log.join(' '), /private/);
    assert.equal(f.replies.length, 1);
  }
});

test('a moved base or head before publication prevents a stale green status', async () => {
  for (const field of ['base', 'head'] as const) {
    const f = fixture(receipt);
    f.services.compare = async () => {
      f.services.current = async () => ({ ...pr, [field]: { ...pr[field], sha: 'c'.repeat(40) } });
      return receipt;
    };
    await assert.rejects(f.start(), /Revision changed/);
    assert.deepEqual(f.states, ['pending']);
  }
});

test('the socket sends only the pinned identifiers and requires a complete response', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'intelli-test-'));
  const socket = join(dir, 'sample.sock');
  let response = JSON.stringify(receipt) + '\n';
  const server = createServer(client => client.once('data', buf => {
    assert.equal(buf.toString(), JSON.stringify(request) + '\n');
    client.write(response);
  }));
  try {
    server.listen(socket);
    await once(server, 'listening');
    assert.deepEqual(await compare(socket, request), receipt);
    response = '{"error":"unknown","error":"candidate_incomplete"}\n';
    await assert.rejects(compare(socket, request), /Invalid response/);
    response = '{"x":{"a":false,"a":true}}\n';
    await assert.rejects(compare(socket, request), /Invalid response/);
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the private poller publishes once and the hosted reader can only inspect the bound status', async t => {
  const original = process.env;
  process.env = { ...original, INTELLI_RETRIEVAL_MODE: 'enforce', INTELLI_RETRIEVAL_PUBLISHER: '44', INTELLI_STATUS_TOKEN: 'writer', GITHUB_TOKEN: 'reader' };
  t.after(() => { process.env = original; });
  const statuses: { state: 'pending' | 'success'; context: string; creator: { id: number } }[] = [];
  let hosted = false, cancelled = false, duplicate = false;
  const flow = { id: 8, head_branch: pr.head.ref, run_attempt: 1, event: 'pull_request', path: '.github/workflows/check.yml',
    status: 'in_progress', head_sha: request.head, pull_requests: [pr] };
  const jobs = [{ name: 'sample', conclusion: 'success', status: 'completed' },
    { name: 'retrieval', conclusion: null, status: 'in_progress',
      steps: [{ name: 'Wait for Intelli retrieval', status: 'in_progress' }] }];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get('authorization'), hosted ? 'Bearer reader' : 'Bearer writer');
    if (hosted) assert.equal(options.method, 'GET');
    if (url.endsWith('/pulls/7')) return Response.json(pr);
    if (url.includes('check.yml/runs?')) {
      const runs = cancelled ? [] : duplicate ? [flow, { ...flow, id: 9 }] : [flow];
      return Response.json({ total_count: runs.length, workflow_runs: runs });
    }
    if (url.includes('/runs/8/attempts/1/jobs?')) return Response.json({ jobs });
    if (url.includes('/runs/8/jobs?') || url.includes('/runs/9/jobs?')) return Response.json({ jobs });
    if (url.includes('/commits/' + request.head + '/statuses?')) return Response.json(statuses);
    if (url.endsWith('/statuses/' + request.head)) {
      assert.equal(options.method, 'POST');
      const body = JSON.parse(String(options.body));
      assert.equal(body.context, context(request));
      assert.deepEqual(Object.keys(body).sort(), ['context', 'description', 'state']);
      statuses.unshift({ ...body, creator: { id: 44 } });
      return Response.json(statuses[0]);
    }
    throw Error('Unexpected request');
  });
  process.env.INTELLI_RETRIEVAL_MODE = 'observe';
  await assert.rejects(poll('mirror', 'socket', () => 'targeted'));
  process.env.INTELLI_RETRIEVAL_MODE = 'enforce';
  await poll('mirror', 'socket', (_, __, enforce) => {
    assert.equal(enforce, true);
    return 'targeted';
  });
  await poll('mirror', 'socket', () => { throw Error('unexpected repeat'); });
  assert.deepEqual(statuses.map(s => s.state), ['success', 'pending']);
  hosted = true;
  await waitForResult(7, request.base, request.head, pr.head.ref);
  await assert.rejects(waitForResult(7, request.base, request.head, 'hermes/t-99999999'));
  await assert.rejects(waitForResult(7, request.head, request.base, pr.head.ref));
  hosted = false;
  statuses.length = 0;
  const previous = process.exitCode;
  try {
    duplicate = true;
    await poll('mirror', 'socket', () => 'full');
    assert.equal(statuses.length, 0);
    duplicate = false;
    await poll('mirror', 'socket', () => {
      cancelled = true;
      return 'full';
    });
    assert.deepEqual(statuses.map(s => s.state), ['pending']);
    assert.equal(process.exitCode, 1);
  } finally {
    process.exitCode = previous;
  }
});
