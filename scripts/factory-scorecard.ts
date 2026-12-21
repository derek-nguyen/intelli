// Private, on-demand report. The existing factory ledger is the source of attempts.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';

const id = z.number().int().positive();
const date = z.string().datetime();
const ledger = z.array(
  z.object({
    issue: id,
    started: date,
    phase: z.string(),
    run: z.string().uuid().optional(),
    head: z
      .string()
      .regex(/^[a-f0-9]{40}$/)
      .optional(),
    pr: id.optional(),
  }),
);
const amount = z.number().nonnegative().finite().nullable();
const costs = z
  .object({
    hourlyUSD: amount,
    platformUSD: amount,
    maintenanceMinutes: amount,
    setupMinutes: amount,
    issues: z.record(
      z.string(),
      z
        .object({
          handsOnMinutes: amount,
          manualEstimateMinutes: amount,
          followUpFix: z.boolean().nullable(),
        })
        .strict(),
    ),
  })
  .strict();
type Costs = z.infer<typeof costs>;
type Job = z.infer<typeof ledger>[number];
export interface Attempt extends Job {
  approved?: string;
  began?: string;
  ended?: string;
  verified?: boolean;
  opened?: string;
  merged?: string;
  firstCI?: string;
  firstCIEnded?: string;
  headChanged?: boolean;
  accepted?: boolean;
}
const repo = 'derek-nguyen/intelli';
function run(program: string, ...args: string[]) {
  return execFileSync(program, args, {
    encoding: 'utf8',
    timeout: 30000,
    maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, DO_NOT_TRACK: '1', GH_PROMPT_DISABLED: '1' },
  }).trim();
}
function gh(path: string, query: string) {
  return run('gh', 'api', 'repos/' + repo + '/' + path, '--paginate', '--jq', query);
}
const check = z.object({
  id,
  run_attempt: id,
  created_at: date,
  updated_at: date,
  conclusion: z.string().nullable(),
});
function ci(head: string) {
  const lines = gh(
    'actions/runs?event=pull_request&per_page=100&head_sha=' + head,
    '.workflow_runs[] | select(.name=="Check Intelli") | {id,run_attempt,created_at,updated_at,conclusion}',
  );
  return lines
    ? lines
        .split('\n')
        .map((line) => check.parse(JSON.parse(line)))
        .sort((a, b) => a.id - b.id)
    : [];
}
function collect(job: Job): Attempt {
  const result: Attempt = { ...job };
  const labels = gh(
    'issues/' + job.issue + '/events?per_page=100',
    '.[] | select(.event=="labeled" and .label.name=="factory:ready" and .actor.login=="derek-nguyen") | .created_at',
  );
  result.approved = labels
    .split('\n')
    .filter((s) => Date.parse(s) <= Date.parse(job.started))
    .sort()
    .at(-1);
  if (job.run) {
    const detail = JSON.parse(run('archon', 'workflow', 'get', job.run, '--json'));
    result.began = detail.started_at;
    result.ended = detail.completed_at ?? undefined;
    if (result.ended)
      result.verified = detail.status === 'completed' && detail.completed_outcome === 'verified';
  }
  if (job.pr && job.head) {
    const pr = JSON.parse(gh('pulls/' + job.pr, '{created_at,merged_at,head:.head.sha}'));
    result.opened = pr.created_at;
    result.headChanged = pr.head !== job.head;
    const runs = ci(job.head);
    let first = runs[0];
    if (first?.run_attempt > 1)
      first = check.parse(
        JSON.parse(
          gh('actions/runs/' + first.id + '/attempts/1', '{id,run_attempt,created_at,updated_at,conclusion}'),
        ),
      );
    if (first?.conclusion) {
      result.firstCI = first.conclusion;
      result.firstCIEnded = first.updated_at;
    }
    if (pr.merged_at) {
      result.merged = pr.merged_at;
      const final = (pr.head === job.head ? runs : ci(pr.head)).at(-1);
      result.accepted =
        result.verified === true &&
        final?.conclusion === 'success' &&
        Date.parse(final.updated_at) <= Date.parse(pr.merged_at);
    }
  }
  return result;
}

function elapsed(a?: string, b?: string) {
  if (!a || !b || Date.parse(b) < Date.parse(a)) return '—';
  const seconds = Math.round((Date.parse(b) - Date.parse(a)) / 1000);
  return Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's';
}
function sum(values: (number | null | undefined)[]) {
  return values.every((v): v is number => v != null) ? values.reduce((a, b) => a + b, 0) : null;
}
function median(values: number[]) {
  if (!values.length) return '—';
  values.sort((a, b) => a - b);
  const lower = values[Math.floor((values.length - 1) / 2)];
  const upper = values[Math.floor(values.length / 2)];
  return elapsed('1970-01-01T00:00:00Z', new Date((upper + lower) / 2).toISOString());
}
// Pick the first ten new issues before looking at outcomes. Preserve later retries.
export function sampleAttempts(jobs: Job[], since: string) {
  const sorted = [...jobs].sort((a, b) => Date.parse(a.started) - Date.parse(b.started));
  const previous = new Set(
    sorted.filter((j) => Date.parse(j.started) < Date.parse(since)).map((j) => j.issue),
  );
  const selected = new Set<number>();
  for (const job of sorted) {
    if (!previous.has(job.issue)) selected.add(job.issue);
    if (selected.size === 10) break;
  }
  return sorted.filter((j) => selected.has(j.issue));
}
export function report(rows: Attempt[], inputs: Costs, since?: string) {
  const ids = [...new Set(rows.map((r) => r.issue))];
  const accepted = [...new Set(rows.filter((r) => r.accepted).map((r) => r.issue))];
  const first = ids.map((n) => rows.find((r) => r.issue === n)!);
  const ciDone = first.filter((r) => r.firstCI);
  const drafts = rows.filter((r) => r.opened);
  const routine = first.filter((r) => r.issue !== 16);
  const green = routine
    .flatMap((r) =>
      r.firstCI === 'success' && r.firstCIEnded && r.approved
        ? [Date.parse(r.firstCIEnded) - Date.parse(r.approved)]
        : [],
    )
    .filter((ms) => ms >= 0);
  const knownFixes = accepted.filter((n) => inputs.issues[n]?.followUpFix != null);
  const effort = sum([inputs.maintenanceMinutes, ...ids.map((n) => inputs.issues[n]?.handsOnMinutes)]);
  const baseline = sum(accepted.map((n) => inputs.issues[n]?.manualEstimateMinutes));
  const cost =
    effort != null && inputs.hourlyUSD != null && inputs.platformUSD != null
      ? (effort * inputs.hourlyUSD) / 60 + inputs.platformUSD
      : null;
  const unitCost = accepted.length && cost != null ? '$' + (cost / accepted.length).toFixed(2) : '—';
  const saved = accepted.length && baseline != null && effort != null ? baseline - effort + ' min' : '—';
  const ratio = (n: number, d: number) => (d ? n + '/' + d : '—');
  return (
    [
      '# Intelli factory scorecard',
      (since
        ? 'Comparison sample · ' + ids.length + '/10 distinct issues since ' + since + '. Updated '
        : 'All tracked attempts through ') +
        new Date().toISOString().slice(0, 16).replace('T', ' ') +
        ' UTC. A dash means pending or unmeasured.',
      '| Measure | Result |\n| --- | --- |\n' +
        [
          ['Distinct issues / attempts', ids.length + ' / ' + rows.length],
          [
            'Blocked attempts / repeat attempts',
            rows.filter((r) => r.phase === 'blocked').length + ' / ' + (rows.length - ids.length),
          ],
          [
            'First attempt verified by Archon',
            ratio(first.filter((r) => r.verified).length, first.filter((r) => r.verified != null).length),
          ],
          [
            'First CI passed on first attempts with a result',
            ratio(ciDone.filter((r) => r.firstCI === 'success').length, ciDone.length),
          ],
          ['Drafts with a changed head', ratio(drafts.filter((r) => r.headChanged).length, drafts.length)],
          ['Median approval to first green CI, excluding setup', median(green) + ' (n=' + green.length + ')'],
          ['Merged issues with verified runs and green CI', accepted.length],
          [
            'Follow-up fixes among assessed merges',
            ratio(knownFixes.filter((n) => inputs.issues[n].followUpFix).length, knownFixes.length),
          ],
          [
            'Recurring maintenance',
            inputs.maintenanceMinutes == null ? '—' : inputs.maintenanceMinutes + ' min',
          ],
          ['Operating cost per accepted issue', unitCost],
          ['Estimated net human time saved before setup', saved],
          ['One-time setup', inputs.setupMinutes == null ? '—' : inputs.setupMinutes + ' min'],
        ]
          .map(([label, v]) => '| ' + label + ' | ' + v + ' |')
          .join('\n'),
      '| Issue | PR | Status | Approval to worker | Worker | Approval to PR | Approval to first CI result | First CI | PR to merge |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n' +
        rows
          .map(
            (r) =>
              '| ' +
              [
                '#' + r.issue,
                r.pr ? '#' + r.pr : '—',
                r.merged ? 'merged' : r.phase,
                elapsed(r.approved, r.began),
                elapsed(r.began, r.ended),
                elapsed(r.approved, r.opened),
                elapsed(r.approved, r.firstCIEnded),
                r.firstCI ?? '—',
                elapsed(r.opened, r.merged),
              ].join(' | ') +
              ' |',
          )
          .join('\n'),
      (since
        ? 'The sample excludes prior issues and includes all retries of selected issues.'
        : 'Issue #16 was a manually started README pilot. The median excludes it. Other totals include the pilot.') +
        ' The median includes only first attempts whose initial draft revision passed the first CI run. A changed head can reflect any edit after publication.',
      'Operating cost includes allocated software and infrastructure plus human time across all attempts, reviews and maintenance. Setup is separate. Estimates include work in progress and can change until the queue is settled.',
    ].join('\n\n') + '\n'
  );
}
if (import.meta.main) {
  const dir = join(homedir(), '.local/state/intelli-factory');
  const load = (file: string) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const all = ledger.parse(load('jobs.json'));
  const sample = process.argv.includes('--sample');
  const since = sample ? date.parse(load('sample-start.json').since) : undefined;
  const jobs = since ? sampleAttempts(all, since) : all;
  const prefix = sample ? 'sample-' : '';
  const inputFile = join(dir, prefix + 'costs.json');
  const initial = existsSync(inputFile) ? readFileSync(inputFile, 'utf8') : undefined;
  const inputs = costs.parse(
    initial !== undefined
      ? JSON.parse(initial)
      : {
          hourlyUSD: null,
          platformUSD: null,
          maintenanceMinutes: null,
          setupMinutes: null,
          issues: {},
        },
  );
  const rows = jobs.map(collect);
  for (const job of jobs)
    inputs.issues[job.issue] ??= { handsOnMinutes: null, manualEstimateMinutes: null, followUpFix: null };
  const markdown = report(rows, inputs, since);
  function save(name: string, text: string) {
    const path = join(dir, prefix + name);
    writeFileSync(path + '.tmp', text, { mode: 0o600 });
    renameSync(path + '.tmp', path);
  }
  if (initial !== (existsSync(inputFile) ? readFileSync(inputFile, 'utf8') : undefined))
    throw Error('Cost inputs changed during collection. Run again.');
  if (initial === undefined || JSON.stringify(costs.parse(JSON.parse(initial))) !== JSON.stringify(inputs))
    save('costs.json', JSON.stringify(inputs, null, 2) + '\n');
  save('scorecard.json', JSON.stringify(rows, null, 2) + '\n');
  save('scorecard.md', markdown);
  process.stdout.write(markdown);
}
