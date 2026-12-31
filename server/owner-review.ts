import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { digest } from './embedding.ts';
import { git, gitBytes, head, tree, type Vault } from './vault.ts';
import { reviewedSave, type Job } from './knowledge.ts';

const sha = z.string().regex(/^[0-9a-f]{40}$/);
const record = z.strictObject({
  job: z.uuid(),
  candidate: sha,
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  decision: z.enum(['approve', 'reject']),
  until: z.number().int(),
});

export function preview(v: Vault, job: Job, candidate: string) {
  const payload = reviewedSave.parse(job.payload);
  z.uuid().parse(job.id);
  sha.parse(candidate);
  if (
    v.owner !== job.owner ||
    v.collection !== job.collection ||
    payload.snapshot !== job.base ||
    head(v) !== job.base ||
    git(v.repo, 'rev-parse', 'refs/heads/intelli/' + job.id) !== candidate ||
    git(v.repo, 'rev-list', '--parents', '-n1', candidate) !== candidate + ' ' + job.base
  )
    throw Error('Stale or unrelated candidate');
  const prior = tree(v.repo, job.base);
  const paths = gitBytes(v.repo, 'diff', '--no-renames', '--name-only', '-z', job.base, candidate)
    .toString()
    .split('\0')
    .filter(Boolean);
  if (!paths.length || paths.length > 12) throw Error('Invalid candidate');
  const files = paths.map((path) => ({
    path,
    before: prior.has(path) ? gitBytes(v.repo, 'show', job.base + ':' + path).toString() : null,
    after: gitBytes(v.repo, 'show', candidate + ':' + path).toString(),
  }));
  const details = {
    owner: v.owner,
    collection: v.collection,
    client: job.client,
    job: job.id,
    request: job.request,
    binding: digest(JSON.stringify(job.grants)),
    base: job.base,
    candidate,
    payload,
    files,
  };
  return { ...details, fingerprint: digest(JSON.stringify(details)) };
}
// Approval authority is exclusive control of the operator directory. Never mount it
// writable in the publisher or mount it at all in the API, remote MCP or gateway.
export function decision(v: Vault, job: Job, candidate: string, dir: string) {
  const path = join(dir, z.uuid().parse(job.id) + '.json');
  if (!existsSync(path)) return 'pending';
  const a = record.parse(JSON.parse(readFileSync(path, 'utf8')));
  const now = Date.now();
  if (
    a.job !== job.id ||
    a.candidate !== candidate ||
    a.until <= now ||
    a.until > now + 900000 ||
    a.fingerprint !== preview(v, job, candidate).fingerprint
  )
    return 'pending';
  return a.decision === 'approve' ? 'pass' : 'reject';
}
export function confirmation(p: ReturnType<typeof preview>, action: string, expected: string) {
  if (expected !== p.fingerprint) throw Error('Preview changed');
  return record.parse({
    job: p.job,
    candidate: p.candidate,
    fingerprint: expected,
    decision: action,
    until: Date.now() + 900000,
  });
}
