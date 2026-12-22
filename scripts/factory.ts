import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const repo = 'derek-nguyen/intelli';
const owner = 'derek-nguyen';
const ready = 'factory:ready';
const board = 15;
const root = process.env.INTELLI_FACTORY_ROOT || process.cwd();
const home = process.env.INTELLI_FACTORY_STATE || join(process.env.HOME!, '.local/state/intelli-factory');
const stateFile = join(home, 'jobs.json');
const now = () => new Date().toISOString();
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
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
  reason?: string;
  pr?: number;
  head?: string;
  merged?: string;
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
    run.completed_outcome === 'needs_changes' &&
    matchesRun(job, i, run)
  );
}
function previousReview(i: Brief, base: string) {
  const last = jobs.filter((j) => j.issue === i.number).at(-1);
  if (!last?.run || last.phase !== 'blocked' || last.reason !== 'Review found defects') return;
  const run: Run = JSON.parse(command('archon', ['workflow', 'get', last.run, '--json']));
  if (run.completed_outcome !== 'needs_changes' || !matchesRun(last, i, run)) return;
  if (git('diff', '--name-only', last.base, base, '--', ...scope(i)!)) return;
  return last.run;
}
function start(i: Brief, retry?: { job: Job; run: Run }) {
  const key = approval(i);
  if (!key || !(retry ? canRepair(retry.job, i, retry.run, jobs) : eligible(i, jobs)))
    throw Error('not eligible');
  git('fetch', 'origin', 'main');
  const base = git('rev-parse', 'origin/main');
  if (retry) requireCheck(base === retry.job.base, 'Base changed');
  const repairOf = retry ? retry.job.run : previousReview(i, base);
  const attempt = key + (retry ? '-repair' : '');
  const branch = 'codex/factory-' + i.number + '-' + key.slice(0, 10) + (retry ? '-repair' : '');
  const job: Job = { issue: i.number, key, base, branch, repairOf, phase: 'starting', started: now() };
  if (retry) {
    retry.job.phase = 'blocked';
    retry.job.reason = 'Review found defects';
  }
  jobs.push(job);
  save();
  requireCheck(stillApproved(job), 'Approval or base changed');
  const task = i.title + '\n\n' + i.body;
  const output = command('archon', [
    'workflow',
    // Pin the installed definition independently of the operator's working branch.
    ...(process.env.INTELLI_FACTORY_DEFINITIONS
      ? ['try', '--source', dirname(process.env.INTELLI_FACTORY_DEFINITIONS)]
      : ['run']),
    '--project',
    'intelli',
    '--workflow',
    'intelli',
    '--from',
    base,
    '--branch',
    branch,
    '--input',
    'mode=implement',
    '--input',
    'task=' + task,
    ...(repairOf ? ['--input', 'repair=' + repairOf] : []),
    '--no-queue',
    '--json',
  ]);
  writeFileSync(join(home, attempt + '.json'), output, { mode: 0o600 });
  const receipt = JSON.parse(output);
  const id = receipt.runId ?? receipt.run_id ?? receipt.id ?? receipt.run?.id;
  if (!/^[0-9a-f-]{36}$/.test(id)) throw Error('no run id');
  job.run = id;
  job.phase = 'running';
  save();
  return job;
}

type Run = {
  id: string;
  workflow_name: string;
  status: string;
  completed_outcome: string;
  working_path: string;
  checkout_baseline?: { commit: string };
  metadata: { inputs: { task: string; mode: string; repair?: string } };
  terminal_record?: { nodes: { node_id: string; state: string }[] };
};
function matchesRun(job: Job, i: Brief, run: Run) {
  return (
    job.issue === i.number &&
    !!job.run &&
    run.id === job.run &&
    run.workflow_name === 'intelli' &&
    run.status === 'completed' &&
    (run.metadata.inputs.repair || undefined) === job.repairOf &&
    run.checkout_baseline?.commit === job.base &&
    run.metadata.inputs.mode === 'implement' &&
    run.metadata.inputs.task === i.title + '\n\n' + i.body &&
    ['prepare', 'work', 'checks', 'review', 'handoff'].every((name) =>
      run.terminal_record?.nodes.some((n) => n.node_id === name && n.state === 'completed'),
    )
  );
}
export function verified(job: Job, i: Brief, run: Run) {
  return job.key === approval(i) && run.completed_outcome === 'verified' && matchesRun(job, i, run);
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
function stillApproved(job: Job) {
  return (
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
      '`, the proposed patch passed strict OpenSpec validation, TypeScript, ontology tests and the scoped review. The published commit is `' +
      job.head?.slice(0, 10) +
      '`. Check GitHub CI for the full suite.',
    'Draft only. Review the diff, acceptance criteria and CI before merging. No deployment was performed.',
  ];
  const body = template.replace(/<!--[\s\S]*?-->/g, () => paragraphs.shift() ?? '');
  requireCheck(!paragraphs.length && body.includes('Closes #' + job.issue), 'Template changed');
  return body;
}
function publish(job: Job, i: Brief, run: Run) {
  requireCheck(verified(job, i, run), 'Unverified run');
  const files = scope(i)!;
  const cwd = run.working_path;
  const work = (...args: string[]) => command('git', args, undefined, cwd);
  requireCheck(
    work('branch', '--show-current') === job.branch && work('rev-parse', 'HEAD') === job.base,
    'Unexpected checkout',
  );
  const artifact = (name: string) => command('archon', ['workflow', 'artifacts', run.id, name]);
  requireCheck(
    artifact('base') === job.base && artifact('review.md') && artifact('checks.log'),
    'Missing evidence',
  );
  // Preserve the final newline and trailing whitespace of the exact reviewed patch.
  const patch = execFileSync('archon', ['workflow', 'artifacts', run.id, 'changes.patch'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
    timeout: 30000,
  });
  work('diff', '--cached', '--quiet');
  command('git', ['apply', '--cached', '--whitespace=error', '-'], patch, cwd);
  work('diff', '--cached', '--check');
  work('diff', '--quiet');
  requireCheck(!work('ls-files', '-z', '--others', '--exclude-standard'), 'Extra files');
  const paths = checkPaths(work('diff', '--cached', '--raw', '-z', '--no-renames'), files);
  const tree = work('write-tree');
  requireCheck(stillApproved(job), 'Approval or base changed');
  work('commit', '-m', i.title);
  job.head = work('rev-parse', 'HEAD');
  requireCheck(
    work('rev-parse', 'HEAD^{tree}') === tree && work('rev-parse', 'HEAD^') === job.base,
    'Commit changed',
  );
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
    'The repository owner can [queue an issue](https://github.com/derek-nguyen/intelli/issues/new?template=factory.md) with a Conventional Commit title, a `Files: README.md` line and `## Task` and `## Acceptance` sections. Apply `factory:ready` after editing. Separate exact file paths with commas. Only include public information.',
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
  if (process.env.INTELLI_FACTORY_DEFINITIONS) {
    for (const f of ['config.yaml', 'workflows/intelli.yaml'])
      requireCheck(
        read(join(root, '.archon', f)) === read(join(process.env.INTELLI_FACTORY_DEFINITIONS, f)),
        'Workflow changed. Inspect before restarting',
      );
  }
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
      job = start(next);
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
    const run: Run = JSON.parse(command('archon', ['workflow', 'get', job.run!, '--json']));
    const active = ['running', 'queued', 'pending', 'paused', 'waiting'].includes(run.status);
    const first = jobs.find((attempt) => attempt.key === key)!;
    if (!approved || Date.now() - Date.parse(first.started) > 45 * 60000) {
      if (active) command('archon', ['workflow', 'cancel', '--run', job.run!]);
      if (!approved) job.phase = 'withdrawn';
      else block(job, 'Time limit reached');
    } else if (active) {
      const runs = JSON.parse(command('archon', ['workflow', 'runs', '--limit', '20', '--json'])).runs;
      const nodes = runs.find((r: Run) => r.id === job!.run)?.active_nodes ?? [];
      const phase = nodes.includes('review')
        ? 'Independent review'
        : nodes.includes('checks')
          ? 'Checks'
          : nodes.includes('work')
            ? job.repairOf
              ? 'Correcting review findings'
              : 'Implementation'
            : 'Preparing';
      heartbeat(items, phase);
      await delay(30000);
      continue;
    } else if (canRepair(job, approved, run, jobs)) {
      try {
        requireCheck(stillApproved(job), 'Approval or base changed');
        job = start(approved, { job, run });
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
        run.completed_outcome === 'needs_changes'
          ? 'Review found defects'
          : run.status === 'completed'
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
