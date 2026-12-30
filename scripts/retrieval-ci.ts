// Run only from the reviewed release on the private evaluator host. No PR code is checked out.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { retrievalImpact } from './ci-scope.ts';
import { verifyComparison } from './recall-score.ts';

const repo = 'derek-nguyen/intelli';
const bot = 'drifty-factory[bot]';
const sha = /^[0-9a-f]{40}$/;
type Pins = { suite: string; harness: string; sizes: Record<string, number> };
const pins: Pins = {
  suite: '1508ab53037a41f900b93f6ffc9918e197369d9a8076c0de989e11dea60fd56d',
  harness: '3725c6e35346457f5d63ebf406511d1ac2e86d86',
  sizes: { development: 71, native: 71, fresh: 28, indirect: 12, validation: 40 },
};
type Pull = {
  number: number; state: string; draft: boolean; user: { login: string };
  base: Ref; head: Ref;
};
type Ref = { ref: string; sha: string; repo: { full_name: string } };
type Request = { number: number; task: string; base: string; head: string };
type State = 'pending' | 'success' | 'failure' | 'error';
type Status = { context: string; creator: { id: number }; state: State };
type Impact = ReturnType<typeof retrievalImpact>;
type Services = {
  current: (number: number) => Promise<Pull>;
  impact: (request: Request) => Impact;
  compare: (request: Request) => Promise<unknown>;
  publish: (request: Request, state: State, description: string) => Promise<void>;
  pause: (ms: number) => Promise<void>;
  log: (event: string) => void;
};

export function identify(pr: Pull): Request {
  const branch = /^hermes\/t-([0-9a-f]{8})$/.exec(pr.head.ref);
  if (!branch || pr.state !== 'open' || !pr.draft || pr.user.login !== bot ||
      pr.base.ref !== 'main' || !Number.isSafeInteger(pr.number) || pr.number < 1 ||
      ![pr.head, pr.base].every(r => r.repo.full_name === repo && sha.test(r.sha)) ||
      pr.head.sha === pr.base.sha) throw Error('Ineligible revision');
  return { number: pr.number, task: 't_' + branch[1], base: pr.base.sha, head: pr.head.sha };
}

// A new main revision must never reuse a success for the previous comparison.
export const context = (r: Request) =>
  ['intelli', 'retrieval-v1', r.number, r.task, r.base].join('/');
export function latest(statuses: Status[], request: Request, publisher: number) {
  return statuses.find(s => s.context === context(request) && s.creator?.id === publisher)?.state;
}

export async function run(request: Request, services: Services, expected = pins) {
  const recheck = async () => {
    const live = identify(await services.current(request.number));
    if (live.number !== request.number || live.base !== request.base || live.head !== request.head ||
        live.task !== request.task) throw Error('Revision changed');
  };
  await recheck();
  await services.publish(request, 'pending', 'Checking retrieval impact');
  let state: State = 'error';
  let message = 'Incomplete evaluation or unavailable evidence';
  try {
    const lane = services.impact(request);
    services.log(lane);
    if (lane === 'standard' || lane === 'targeted') {
      state = 'success';
      message = lane === 'standard' ? 'Standard CI applies' : 'Targeted CI applies';
    } else {
      const delays = [0, 5000, 20000, 60000];
      for (const [attempt, delay] of delays.entries()) {
        if (delay) await services.pause(delay);
        await recheck();
        const receipt = await services.compare(request);
        // Retry only an explicit, completed response. Never replay an unknown submission.
        if (receipt && typeof receipt === 'object' && Object.keys(receipt).length === 1 &&
            'error' in receipt && (receipt.error === 'baseline_incomplete' || receipt.error === 'candidate_incomplete')) {
          services.log('attempt ' + (attempt + 1) + ' ' + receipt.error);
          continue;
        }
        const passed = verifyComparison(receipt, request, expected);
        state = passed ? 'success' : 'failure';
        message = passed ? 'Retrieval comparison passed' : 'Retrieval regression';
        break;
      }
    }
  } catch {
    // Socket, Git and scorer diagnostics can include private source and environment data.
    services.log('Verification interrupted');
  }
  await recheck();
  await services.publish(request, state, message);
  return state;
}

export function compare(socket: string, request: Request): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const client = createConnection(socket);
    const timer = setTimeout(() => client.destroy(Error('Timeout')), 1_330_000);
    let text = '';
    client.setEncoding('utf8');
    client.once('connect', () => client.write(JSON.stringify(request) + '\n'));
    client.on('data', chunk => {
      text += chunk;
      if (text.length > 65536) client.destroy(Error('Oversized response'));
      else if (text.includes('\n')) client.destroy();
    });
    client.once('error', reject);
    client.once('close', () => {
      clearTimeout(timer);
      try {
        if (text.indexOf('\n') !== text.length - 1 || !text.length) throw Error();
        // JSON.parse otherwise silently collapses duplicate fields. Count object
        // delimiters outside strings and compare with the surviving properties.
        const fields = text.replace(/"(?:[^"\\]|\\.)*"/g, '').split(':').length - 1;
        let seen = 0;
        const result: unknown = JSON.parse(text, (_, value) => {
          if (value && typeof value === 'object' && !Array.isArray(value)) seen += Object.keys(value).length;
          return value;
        });
        if (seen !== fields) throw Error();
        resolve(result);
      } catch { reject(Error('Invalid response')); }
    });
  });
}

export function impact(request: Request, mirror: string, enforce = false): Impact {
  const git = (...args: string[]) => execFileSync('git', ['--git-dir', mirror, ...args], {
    env: { PATH: '/usr/bin:/bin', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0',
      GIT_NO_REPLACE_OBJECTS: '1' },
    timeout: 80000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  });
  git('fetch', '--no-tags', '--quiet', 'https://github.com/' + repo + '.git',
    '+refs/heads/main:refs/ci/base', '+refs/pull/' + request.number + '/head:refs/ci/head');
  if (git('rev-parse', 'refs/ci/base').trim() !== request.base ||
      git('rev-parse', 'refs/ci/head').trim() !== request.head) throw Error('Stale mirror');
  git('merge-base', '--is-ancestor', request.base, request.head);
  if (enforce) {
    const file = '.github/workflows/check.yml';
    const trusted = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    for (const revision of [request.base, request.head]) {
      if (git('show', revision + ':' + file) !== trusted) throw Error('Workflow drift');
    }
  }
  return retrievalImpact(git('diff', '--no-renames', '--no-abbrev', '--raw', '-z', request.base, request.head));
}

async function api<T>(path: string, token?: string, body?: object): Promise<T> {
  const response = await fetch('https://api.github.com/repos/' + repo + path, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { Accept: 'application/vnd.github+json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw Error('GitHub request failed');
  return await response.json() as T;
}

const current = (number: number, token?: string) => api<Pull>('/pulls/' + number, token);
function publisherId() {
  const id = Number(process.env.INTELLI_RETRIEVAL_PUBLISHER);
  if (!Number.isSafeInteger(id) || id <= 0) throw Error('Invalid publisher');
  return id;
}
async function status(request: Request, token: string) {
  const entries = await api<Status[]>('/commits/' + request.head + '/statuses?per_page=100', token);
  const state = latest(entries, request, publisherId());
  if (!state && entries.length >= 100) throw Error('Incomplete status history');
  return state;
}

// Read-only GitHub-hosted job. Never give this process the publisher credential.
export async function waitForResult(number: number, base: string, head: string, branch: string) {
  const token = process.env.GITHUB_TOKEN;
  if (!token || !sha.test(base) || !sha.test(head)) throw Error();
  const check = async () => {
    const pull = await current(number, token);
    if (pull.head.ref !== branch || pull.number !== number) throw Error();
    const request = identify(pull);
    if (request.base !== base || request.head !== head) throw Error();
    return request;
  };
  const request = await check();
  for (let i = 0; i < 220; i++) {
    const result = await status(request, token);
    if (result === 'success') {
      await check();
      return;
    }
    if (result && result !== 'pending') throw Error();
    await sleep(30000);
  }
  throw Error('Timed out');
}

// Single scheduled consumer. Existing pending or terminal statuses require operator
// inspection instead of replay. Run under a host lock across the complete batch.
type Workflow = {
  event: string; id: number; run_attempt: number; path: string; head_branch: string; head_sha: string; status: string;
  pull_requests: { number: number; head: { sha: string; ref: string }; base: { sha: string; ref: string } }[];
};
type Job = { name: string; status: string; conclusion: string | null; steps?: { name: string; status: string }[] };

export function requested(flow: Workflow, jobs: Job[], request: Request) {
  const branch = 'hermes/' + request.task.replace('_', '-');
  return flow.head_branch === branch && flow.event === 'pull_request' && flow.path === '.github/workflows/check.yml' &&
    flow.status === 'in_progress' && flow.head_sha === request.head &&
    flow.pull_requests.length === 1 &&
    flow.pull_requests.some(p => p.number === request.number && p.head.ref === branch && p.base.ref === 'main' &&
      p.head.sha === request.head && p.base.sha === request.base) &&
    jobs.some(j => j.name === 'sample' && j.conclusion === 'success') &&
    jobs.some(j => j.name === 'retrieval' && j.status === 'in_progress' &&
      j.steps?.some(s => s.name === 'Wait for Intelli retrieval' && s.status === 'in_progress'));
}

export async function poll(mirror: string, socket: string, classify = impact) {
  const token = process.env.INTELLI_STATUS_TOKEN;
  if (!token || !mirror || !socket || process.env.INTELLI_RETRIEVAL_MODE !== 'enforce') throw Error();
  const publisher = publisherId();
  const services: Services = {
    current: number => current(number, token),
    impact: request => classify(request, mirror, true),
    compare: request => compare(socket, request),
    publish: async (request, state, description) => {
      const result = await api<Status>('/statuses/' + request.head, token, {
        context: context(request), state, description,
      });
      if (result.creator.id !== publisher || result.state !== state) throw Error();
    },
    log: event => console.log(new Date().toISOString(), event),
    pause: sleep,
  };
  const url = '/actions/workflows/check.yml/runs?event=pull_request&status=in_progress&per_page=100';
  const workflows = async () => {
    const page = await api<{ total_count: number; workflow_runs: Workflow[] }>(url, token);
    if (page.total_count !== page.workflow_runs.length) throw Error('Incomplete run list');
    return page.workflow_runs;
  };
  for (const flow of await workflows()) {
    for (const pr of flow.pull_requests) {
      try {
        const pull = await services.current(pr.number);
        if (pull.user.login !== bot) continue;
        const request = identify(pull);
        const { jobs } = await api<{ jobs: Job[] }>('/actions/runs/' + flow.id + '/jobs?per_page=100', token);
        if (!requested(flow, jobs, request) || await status(request, token)) continue;
        services.log('PR ' + pr.number + ' ' + request.base + ' ' + request.head);
        const state = await run(request, {
          ...services,
          current: async number => {
            const matching = (await workflows()).filter(r => r.pull_requests.some(p => p.number === number));
            if (matching.length !== 1) throw Error('Ambiguous run');
            const [active] = matching;
            if (active.id !== flow.id || active.run_attempt !== flow.run_attempt ||
                !Number.isSafeInteger(active.run_attempt)) throw Error('Run superseded');
            const jobPath = '/actions/runs/' + flow.id + '/attempts/' + flow.run_attempt + '/jobs?per_page=100';
            const fresh = await api<{ jobs: Job[] }>(jobPath, token);
            if (!requested(active, fresh.jobs, request)) throw Error('No active request');
            return services.current(number);
          },
        });
        services.log(state);
        if (state === 'error') process.exitCode = 1;
      } catch {
        services.log('PR ' + pr.number + ' requires operator inspection');
        process.exitCode = 1;
      }
    }
  }
}

if (import.meta.main) {
  const [mode, value, base, head, branch] = process.argv.slice(2);
  try {
    if (mode === '--observe' && sha.test(value) && sha.test(base)) {
      let lane: Impact = 'full';
      try {
        lane = retrievalImpact(execFileSync('git', ['diff', '--no-renames', '--no-abbrev', '--raw', '-z', value, base],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
      } catch { /* Missing refs or oversized observation never relax the checks. */ }
      console.log('Proposed retrieval lane', lane);
    } else if (mode === '--poll') {
      await poll(process.env.INTELLI_CI_MIRROR!, process.env.INTELLI_RECALL_SOCKET!);
    } else if (mode === '--preview' && /^[1-9]\d{0,6}$/.test(value)) {
      const request = identify(await current(Number(value)));
      console.log(request.number, request.base, request.head, impact(request, process.env.INTELLI_CI_MIRROR!));
    } else if (mode === '--wait' && /^[1-9]\d{0,6}$/.test(value)) {
      await waitForResult(Number(value), base, head, branch);
    } else throw Error();
  } catch {
    console.error('Retrieval check unavailable or failed. Inspect the exact PR status and private runner.');
    process.exitCode = 1;
  }
}
