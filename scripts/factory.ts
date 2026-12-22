import { execFileSync } from 'node:child_process';
import { checkPatch } from './factory/checks.ts';
import { Canvas, hash as digest, type Run } from './factory/canvas.ts';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const repo = 'derek-nguyen/intelli';
const owner = 'derek-nguyen';
const ready = 'factory:ready';
const board = 15;
const root = process.env.INTELLI_FACTORY_ROOT || process.cwd();
const home = process.env.INTELLI_FACTORY_STATE || join(process.env.HOME!, '.local/state/intelli-factory');
const stateFile = join(home, 'jobs.json');
const now = () => new Date().toISOString();
const limit = 45 * 60000;
const read = (path: string) => readFileSync(path, 'utf8');
const command = (cmd: string, args: string[], input?: string, cwd = root) =>
  execFileSync(cmd, args, {
    cwd,
    input,
    encoding: 'utf8',
    timeout: 90000,
    maxBuffer: 4 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, DO_NOT_TRACK: '1', GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0' },
  }).trim();
const git = (...args: string[]) => command('git', args);
const api = (path: string, data?: object, method = 'POST') =>
  JSON.parse(
    command(
      'gh',
      ['api', 'repos/' + repo + '/' + path, ...(data ? ['-X', method, '--input', '-'] : [])],
      data ? JSON.stringify(data) : undefined,
    ),
  );

type Actor = { login: string } | null;
export interface Brief {
  number: number;
  title: string;
  body: string;
  author: Actor;
  editor: Actor;
  lastEditedAt: string | null;
  state: string;
  timelineItems: {
    nodes: {
      id: string;
      actor: Actor;
      createdAt: string;
      label: { name: string } | null;
      __typename: string;
    }[];
  };
}
const fields = `number title body author{login} editor{login} lastEditedAt state
  timelineItems(last:50,itemTypes:[LABELED_EVENT,UNLABELED_EVENT,RENAMED_TITLE_EVENT]){
    nodes{__typename ... on RenamedTitleEvent{id actor{login} createdAt} ... on LabeledEvent{id actor{login} createdAt label{name}}
    ... on UnlabeledEvent{id actor{login} createdAt label{name}}}}`;
function issues() {
  const query = `query { repository(owner:"derek-nguyen",name:"intelli"){
    issues(first:50,states:OPEN,labels:["factory:ready"],orderBy:{field:CREATED_AT,direction:ASC}){
      nodes{${fields}} pageInfo{hasNextPage}
    }
  }}`;
  const data = JSON.parse(command('gh', ['api', 'graphql', '-f', 'query=' + query])).data.repository.issues;
  if (data.pageInfo.hasNextPage) throw Error('queue capacity');
  return (data.nodes as Brief[]).filter((i) => i.number !== board && i.author?.login === owner);
}

export function approval(i: Brief) {
  const label = i.timelineItems.nodes
    .filter((n) => n.label?.name === ready || n.__typename === 'RenamedTitleEvent')
    .at(-1);
  if (
    i.state !== 'OPEN' ||
    i.author?.login !== owner ||
    label?.__typename !== 'LabeledEvent' ||
    label.actor?.login !== owner ||
    (i.lastEditedAt &&
      (i.editor?.login !== owner || Date.parse(i.lastEditedAt) >= Date.parse(label.createdAt)))
  )
    return;
  return digest(JSON.stringify([i.number, i.title, i.body, i.lastEditedAt, label.id]));
}
export function scope(i: Brief) {
  const body = i.body.replace(/<!--[\s\S]*?-->/g, '').replaceAll('\r', '');
  const sections = /^## Task[ \t]*\n([\s\S]*?)^## Acceptance[ \t]*\n([\s\S]*)$/m.exec(body);
  const files = /^Files: (.+)$/m
    .exec(body)?.[1]
    .split(',')
    .map((p) => p.trim());
  if (
    (body.match(/^Files: /gm) ?? []).length !== 1 ||
    !files?.length ||
    files.length > 20 ||
    files.some(
      (p) =>
        !/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/.test(p) ||
        /^(?:AGENTS\.md|deploy\/|scripts\/factory|package(?:-lock)?\.json)/.test(p),
    ) ||
    !sections?.[1].trim() ||
    !sections[2].trim() ||
    i.body.length > 8000 ||
    !/^(feat|fix|refactor|perf|style|docs|test|build|ci|chore)(\([a-z0-9-]+\))?: [^\r\n]{1,110}$/.test(
      i.title,
    )
  )
    return;
  return files;
}
type Phase = 'starting' | 'running' | 'blocked' | 'review' | 'merged' | 'withdrawn';
interface Job {
  issue: number;
  key: string;
  base: string;
  branch: string;
  phase: Phase;
  started: string;
  run?: string;
  repairOf?: string;
  briefHash?: string;
  began?: string;
  ended?: string;
  verified?: boolean;
  reason?: string;
  pr?: number;
  head?: string;
  merged?: string;
  closed?: boolean;
}
const jobs: Job[] = import.meta.main && existsSync(stateFile) ? JSON.parse(read(stateFile)) : [];
function save() {
  writeFileSync(stateFile + '.tmp', JSON.stringify(jobs, null, 2), { mode: 0o600 });
  renameSync(stateFile + '.tmp', stateFile);
}
export function eligible(i: Brief, history: Job[]) {
  const key = approval(i);
  return (
    !!key &&
    !!scope(i) &&
    !history.some(
      (j) =>
        j.key === key ||
        (j.issue === i.number && ['starting', 'running', 'review', 'merged'].includes(j.phase)),
    )
  );
}
// A fresh owner label may resume an unchanged brief on a newer base. An
// automatic second attempt always uses the original approval and revision.
export function canRepair(job: Job, i: Brief, run: Run, history: Job[]) {
  return (
    job.phase === 'running' &&
    !job.repairOf &&
    !job.head &&
    !job.pr &&
    job.key === approval(i) &&
    history.filter((j) => j.key === job.key).length === 1 &&
    run.evidence?.verdict === 'needs_changes' &&
    matchesRun(job, i, run)
  );
}
function previousReview(i: Brief, base: string) {
  const last = jobs.filter((j) => j.issue === i.number).at(-1);
  if (
    !last?.run ||
    last.phase !== 'blocked' ||
    last.reason !== 'Review found defects' ||
    last.briefHash !== digest(i.title + '\n\n' + i.body)
  )
    return;
  const run: Run = JSON.parse(read(join(home, last.run + '.json')));
  if (run.evidence?.verdict !== 'needs_changes' || !matchesRun(last, i, run)) return;
  if (git('diff', '--name-only', last.base, base, '--', ...scope(i)!)) return;
  return run;
}

async function start(canvas: Canvas, i: Brief, retry?: { job: Job; run: Run }) {
  const key = approval(i);
  if (!key || !(retry ? canRepair(retry.job, i, retry.run, jobs) : eligible(i, jobs)))
    throw Error('not eligible');
  git('fetch', 'origin', 'main');
  const base = git('rev-parse', 'origin/main');
  if (retry) requireCheck(base === retry.job.base, 'Base changed');
  const prior = retry?.run ?? previousReview(i, base);
  const branch = 'codex/factory-' + i.number + '-' + key.slice(0, 10) + (retry ? '-repair' : '');
  const brief = i.title + '\n\n' + i.body;
  const job: Job = {
    issue: i.number,
    key,
    base,
    branch,
    repairOf: prior?.id,
    briefHash: digest(brief),
    phase: 'starting',
    started: now(),
  };
  if (retry) {
    retry.job.phase = 'blocked';
    retry.job.reason = 'Review found defects';
  }
  jobs.push(job);
  save();
  requireCheck(stillApproved(job), 'Approval or base changed');
  job.run = await canvas.dispatch(
    {
      issue: job.issue,
      base,
      key,
      brief,
      files: scope(i),
      expires: deadline(job) / 1000,
    },
    prior,
  );
  job.phase = 'running';
  save();
  return job;
}

function matchesRun(job: Job, i: Brief, run: Run) {
  const e = run.evidence;
  return (
    !!e &&
    !!run.patch &&
    !!job.run &&
    run.id === job.run &&
    run.status === 'COMPLETED' &&
    run.checked === e.digest &&
    !!run.completed_at &&
    !!run.started_at &&
    e.probe === false &&
    e.run === job.run &&
    e.issue === i.number &&
    job.issue === i.number &&
    e.key === job.key &&
    e.base === job.base &&
    job.briefHash === digest(i.title + '\n\n' + i.body) &&
    e.repairOf === (job.repairOf ?? null) &&
    e.review.trim().length > 0 &&
    e.digest === digest(run.patch) &&
    JSON.stringify(e.checks) === JSON.stringify(['scope', 'patch', 'independent-review'])
  );
}

export function verified(job: Job, i: Brief, run: Run) {
  return job.key === approval(i) && run.evidence?.verdict === 'verified' && matchesRun(job, i, run);
}
function requireCheck(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export function checkPaths(raw: string, files: string[]) {
  // Git --raw -z alternates metadata and a literal path, including any trailing spaces.
  const entries = raw.split('\0');
  requireCheck(entries.pop() === '' && entries.length > 0 && entries.length % 2 === 0, 'Invalid Git diff');
  const paths: string[] = [];
  for (let index = 0; index < entries.length; index += 2) {
    const path = entries[index + 1];
    requireCheck(
      /^:(000000|100644) 100644 [a-f0-9]+ [a-f0-9]+ [AM]$/.test(entries[index]) && files.includes(path),
      'Unexpected path or file mode',
    );
    paths.push(path);
  }
  return paths;
}
function deadline(job: Job) {
  return Date.parse(jobs.find((j) => j.key === job.key)!.started) + limit;
}
function stillApproved(job: Job) {
  return (
    Date.now() < deadline(job) &&
    issues().some((i) => i.number === job.issue && approval(i) === job.key) &&
    api('git/ref/heads/main').object.sha === job.base
  );
}
function description(job: Job, paths: string[]) {
  const template = git('show', job.base + ':.agents/skills/intelli-prepare-pr/assets/pr-description.md');
  const paragraphs = [
    'Closes #' + job.issue + '. The approved issue contains the task and acceptance criteria.',
    'Updated ' + paths.map((p) => '`' + p + '`').join(', ') + '. See the file diff for the proposed change.',
    'On base `' +
      job.base.slice(0, 10) +
      '`, the proposed patch passed strict OpenSpec validation, TypeScript, ontology tests, vault compatibility and independent OpenHands review. The published commit is `' +
      job.head?.slice(0, 10) +
      '`. Check GitHub CI for the full suite.',
    'Draft only. Review the diff, acceptance criteria and CI before merging. No deployment was performed.',
  ];
  const body = template.replace(/<!--[\s\S]*?-->/g, () => paragraphs.shift() ?? '');
  requireCheck(!paragraphs.length && body.includes('Closes #' + job.issue), 'Template changed');
  return body;
}
// Apply the tested patch to a private index without touching the owner's checkout.
export function prepareCommit(repoRoot: string, base: string, title: string, files: string[], patch: string) {
  const scratch = mkdtempSync(join(tmpdir(), 'index-'));
  try {
    const index = (args: string[], input?: string) =>
      execFileSync('git', args, {
        cwd: repoRoot,
        env: { ...process.env, GIT_INDEX_FILE: join(scratch, 'index') },
        timeout: 30000,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
        input,
      });
    index(['read-tree', base]);
    index(['apply', '--cached', '--whitespace=error', '-'], patch);
    index(['diff', '--cached', '--check', base]);
    const paths = checkPaths(index(['diff', '--cached', '--raw', '-z', '--no-renames', base]), files);
    const tree = index(['write-tree']).trim();
    const head = index(['commit-tree', tree, '-p', base, '-m', title]).trim();
    requireCheck(
      index(['rev-parse', head + '^{tree}']).trim() === tree &&
        index(['rev-parse', head + '^']).trim() === base,
      'Commit changed',
    );
    return { head, paths };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function publish(job: Job, i: Brief, run: Run) {
  requireCheck(verified(job, i, run), 'Unverified run');
  const { head, paths } = prepareCommit(root, job.base, i.title, scope(i)!, run.patch!);
  job.head = head;
  const body = description(job, paths);
  save();
  requireCheck(stillApproved(job), 'Approval or base changed');
  git('push', 'origin', job.head + ':refs/heads/' + job.branch);
  requireCheck(
    stillApproved(job) && api('git/ref/heads/' + job.branch).object.sha === job.head,
    'Remote changed',
  );
  const pr = api('pulls', { base: 'main', head: job.branch, title: i.title, body, draft: true });
  requireCheck(pr.draft && pr.head.sha === job.head && pr.base.ref === 'main', 'Unexpected PR');
  job.pr = pr.number;
  job.phase = 'review';
  save();
}

function block(job: Job, reason: string) {
  job.phase = 'blocked';
  job.reason = reason;
  save();
}
function reconcile() {
  for (const job of jobs.filter((j) => j.phase === 'blocked' && !j.closed)) {
    if (api('issues/' + job.issue).state === 'closed') job.closed = true;
  }
  for (const job of jobs.filter((j) => j.phase === 'review')) {
    const pr = api('pulls/' + job.pr);
    if (pr.merged_at) {
      job.phase = 'merged';
      job.merged = pr.merged_at;
      delete job.reason;
    } else if (pr.state === 'closed') block(job, 'PR closed without merging');
    else if (pr.head.sha !== job.head) job.reason = 'PR revision changed. Review manually';
    else {
      const runs = api('actions/runs?event=pull_request&head_sha=' + job.head + '&per_page=10').workflow_runs;
      const ci = runs.find((r: { name: string }) => r.name === 'Check Intelli');
      job.reason =
        !ci || ci.status !== 'completed'
          ? 'CI pending'
          : ci.conclusion === 'success'
            ? 'CI passed'
            : 'CI needs attention';
    }
  }
  save();
}
const marker = '<!-- intelli-factory-dashboard -->';
export function dashboard(queue: Brief[], history: Job[], time: Date, step: string) {
  const visible = history.filter(
    (j) =>
      !j.closed &&
      j.phase !== 'withdrawn' &&
      !history.some((other) => other.issue === j.issue && other.started > j.started),
  );
  const rows = (phase: Phase) => visible.filter((j) => j.phase === phase).reverse();
  const links = (j: Job) => '#' + j.issue + (j.pr ? ' → #' + j.pr : '') + (j.reason ? ' · ' + j.reason : '');
  const pending = queue.filter(
    (i) =>
      !history.some((j) => j.key === approval(i)) &&
      !visible.some((j) => j.issue === i.number && ['running', 'review', 'merged'].includes(j.phase)),
  );
  const waiting = pending.filter((i) => approval(i) && scope(i));
  const attention = [
    ...rows('blocked').map(links),
    ...rows('review')
      .filter((j) => j.reason === 'CI needs attention')
      .map(links),
    ...pending
      .filter((i) => !waiting.includes(i))
      .map((i) => '#' + i.number + ' · check format and reapply owner approval'),
  ];
  const running = rows('running').map(
    (j) => links(j) + ' · ' + step + ' · started ' + j.started.slice(0, 16).replace('T', ' ') + ' UTC',
  );
  const merged = history.filter(
    (j) => j.merged && Date.parse(j.merged) >= time.valueOf() - 7 * 86400000,
  ).length;
  const list = (values: string[]) => values.slice(0, 20).join('<br>') || '—';
  return [
    marker,
    '**' +
      (running.length ? 'Working' : attention.length ? 'Needs attention' : 'Idle') +
      '** · Last heartbeat ' +
      time.toISOString().slice(0, 16).replace('T', ' ') +
      ' UTC',
    'If this heartbeat is over 20 minutes old, check the scheduler. Idle means no worker is running.',
    [
      '| Stage | Issues and pull requests |',
      '| --- | --- |',
      '| In progress | ' + list(running) + ' |',
      '| Blocked | ' + list(attention) + ' |',
      '| In review | ' +
        list(
          rows('review')
            .filter((j) => j.reason !== 'CI needs attention')
            .map(links),
        ) +
        ' |',
      '| Approved backlog | ' + list(waiting.map((i) => '#' + i.number)) + ' |',
      '| Recently merged | ' + list(rows('merged').slice(0, 8).map(links)) + ' |',
    ].join('\n'),
    '**Last 7 days** · ' +
      merged +
      ' merged · ' +
      history.filter((j) => j.phase === 'blocked' && Date.parse(j.started) >= time.valueOf() - 7 * 86400000)
        .length +
      ' blocked runs',
    'OpenHands handles implementation and independent review. The repository owner can [queue an issue](https://github.com/derek-nguyen/intelli/issues/new?template=factory.md) with a Conventional Commit title, a `Files: README.md` line and `## Task` and `## Acceptance` sections. Apply `factory:ready` after editing. Separate exact file paths with commas. Only include public information.',
    'Remove the label to withdraw approval. Reapply it to retry a blocked task. A verified run opens a draft PR. Merging and deployment remain manual.',
  ].join('\n\n');
}
function heartbeat(queue: Brief[], step = 'starting') {
  const old = api('issues/' + board);
  requireCheck(
    old.state === 'open' && old.user.login === owner && old.body.startsWith(marker),
    'Dashboard unavailable',
  );
  const body = dashboard(queue, jobs, new Date(), step);
  const stable = (s: string) => s.replace(/heartbeat [^\n]+ UTC/, 'heartbeat');
  const stamp = /heartbeat (\d{4}-\d\d-\d\d \d\d:\d\d) UTC/.exec(old.body)?.[1];
  if (
    stable(old.body) !== stable(body) ||
    !stamp ||
    Date.now() - Date.parse(stamp.replace(' ', 'T') + ':00Z') >= 9 * 60000
  )
    api('issues/' + board, { body }, 'PATCH');
}

async function tick() {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  requireCheck(
    git('remote', 'get-url', 'origin') === 'https://github.com/' + repo + '.git',
    'Unexpected repository',
  );
  const canvas = new Canvas();
  await canvas.ready();
  requireCheck(command('gh', ['api', 'user', '--jq', '.login']) === owner, 'Unexpected GitHub account');
  const queue = issues();
  for (const job of jobs.filter((j) => j.phase === 'starting'))
    block(job, 'Interrupted start. Inspect before retry');
  reconcile();
  heartbeat(queue);
  let job = jobs.find((j) => j.phase === 'running');
  if (!job) {
    const next = queue.find((i) => eligible(i, jobs));
    if (!next) return;
    try {
      job = await start(canvas, next);
    } catch (error) {
      const failed = jobs.find((j) => j.phase === 'starting');
      if (failed) block(failed, 'Start interrupted. Inspect before retry');
      heartbeat(queue);
      throw error;
    }
  }
  while (job.phase === 'running') {
    const items = issues();
    const { issue, key } = job;
    const approved = items.find((i) => i.number === issue && approval(i) === key);
    const run = await canvas.read(job.run!);
    job.began = run.started_at ?? undefined;
    const active = ['RUNNING', 'PENDING', 'QUEUED'].includes(run.status);
    if (!approved || Date.now() >= deadline(job) || api('git/ref/heads/main').object.sha !== job.base) {
      if (active) await canvas.cancel(job.run!);
      if (!approved) job.phase = 'withdrawn';
      else block(job, Date.now() >= deadline(job) ? 'Time limit reached' : 'Base changed');
      save();
      heartbeat(items);
      return;
    }
    if (active) {
      const phase = await canvas.phase(job.run!);
      heartbeat(items, phase);
      await delay(30000);
      continue;
    }
    if (
      run.patch &&
      run.evidence &&
      run.evidence.probe === false &&
      run.evidence.base === job.base &&
      run.evidence.key === job.key &&
      run.evidence.issue === issue &&
      run.evidence.verdict !== 'blocked'
    ) {
      heartbeat(items, 'Checks');
      try {
        checkPatch(root, job.base, run.patch);
        run.checked = digest(run.patch);
      } catch {
        block(job, 'Repository checks failed');
        heartbeat(items);
        return;
      }
    }
    writeFileSync(join(home, run.id + '.json'), JSON.stringify(run), { mode: 0o600 });
    job.ended = now();
    job.verified = verified(job, approved, run);
    save();
    if (canRepair(job, approved, run, jobs)) {
      try {
        requireCheck(stillApproved(job), 'Approval or base changed');
        job = await start(canvas, approved, { job, run });
      } catch (error) {
        block(
          jobs.find((j) => j.phase === 'starting') ?? job,
          'Correction stopped. Inspect approval, base and evidence',
        );
        heartbeat(issues());
        throw error;
      }
    } else if (!verified(job, approved, run)) {
      block(
        job,
        matchesRun(job, approved, run) && run.evidence?.verdict === 'needs_changes'
          ? 'Review found defects'
          : run.status === 'COMPLETED'
            ? 'Review blocked or evidence missing'
            : 'Worker failed or cancelled',
      );
    } else {
      try {
        publish(job, approved, run);
      } catch (error) {
        block(job, 'Publication stopped. Inspect the run and branch before retry');
        heartbeat(issues());
        throw error;
      }
    }
    save();
    heartbeat(issues());
  }
}
if (import.meta.main) {
  try {
    await tick();
  } catch (error) {
    console.error(
      'Factory stopped.',
      error instanceof Error && !('cmd' in error)
        ? error.message.split('\n')[0].slice(0, 160)
        : 'Command failed. Check local evidence',
    );
    process.exitCode = 1;
  }
}
