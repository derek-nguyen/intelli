import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const prefix = '/api/automation/v1';
const uuid = /^[a-f0-9-]{36}$/;

export interface Evidence {
  run: string;
  issue: number;
  base: string;
  key: string;
  repairOf: string | null;
  probe: boolean;
  checks: string[];
  verdict: 'verified' | 'needs_changes' | 'blocked';
  review: string;
  digest: string;
  chunks: number;
}
export interface Run {
  id: string;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  evidence?: Evidence;
  checked?: string;
  patch?: string;
}
export const hash = (s: string) => createHash('sha256').update(s).digest('hex');

export class Canvas {
  private readonly host: string;
  private readonly owner: string;
  private readonly key: string;
  private readonly automation: string;
  private readonly socketPath: string;

  constructor(
    credentials = process.env.CREDENTIALS_DIRECTORY!,
    socketPath = '/run/intelli-canvas/serve.sock',
  ) {
    this.socketPath = socketPath;
    const settings = readFileSync(join(credentials, 'canvas.env'), 'utf8');
    this.host = /^CANVAS_HOST=(.+)$/m.exec(settings)![1];
    this.owner = /^OWNER_LOGIN=(.+)$/m.exec(settings)![1];
    this.key = readFileSync(join(credentials, 'canvas.key'), 'utf8').trim();
    this.automation = process.env.INTELLI_WRITER_ID!;
    if (!uuid.test(this.automation)) throw Error('Missing OpenHands writer');
  }

  private async api<T>(path: string, method = 'GET', data?: unknown, optional = false): Promise<T> {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          socketPath: this.socketPath,
          path: prefix + path,
          method,
          headers: {
            Host: 'localhost',
            'Tailscale-User-Login': this.owner,
            Origin: 'https://' + this.host,
            'Content-Type': 'application/json',
            'X-Session-API-Key': this.key,
          },
        },
        (res) => {
          let raw = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            raw += chunk;
            if (raw.length > 4000000) res.destroy(Error('Oversized response'));
          });
          res.on('error', reject);
          res.on('end', () => {
            if (optional && res.statusCode === 404) return resolve(undefined as T);
            if (Math.floor((res.statusCode ?? 0) / 100) !== 2)
              return reject(Error('OpenHands returned ' + res.statusCode));
            try {
              resolve(raw ? JSON.parse(raw) : undefined);
            } catch (err) {
              reject(err);
            }
          });
        },
      );
      req.setTimeout(20000, () => req.destroy(Error('OpenHands timeout')));
      req.on('error', reject);
      req.end(data === undefined ? undefined : JSON.stringify(data));
    });
  }

  async ready() {
    const info = await this.api<{
      id: string;
      factory_id: string;
      visibility: string;
      enabled: boolean;
      entrypoint: string;
      tarball_path: string;
    }>('/' + this.automation);
    if (
      info.id !== this.automation ||
      info.factory_id !== process.env.INTELLI_SOFTWARE_ID ||
      info.visibility !== 'private' ||
      !info.enabled ||
      info.entrypoint !== 'python3 writer.py' ||
      info.tarball_path !== process.env.INTELLI_WRITER_BUNDLE
    )
      throw Error('Unexpected OpenHands writer');
  }

  private async get<T>(key: string) {
    return (
      await this.api<{ value: T } | undefined>(
        '/kv/' + key + '?automation_id=' + this.automation,
        'GET',
        undefined,
        true,
      )
    )?.value;
  }

  async dispatch(ticket: object, prior?: Run) {
    await this.ready();
    const path = '/' + this.automation + '/dispatch';
    const { id } = await this.api<{ id: string }>(path, 'POST', {});
    if (!uuid.test(id)) throw Error('Missing OpenHands run ID');
    const put = (key: string, value: unknown) =>
      this.api('/kv/' + key + '?automation_id=' + this.automation + '&nx=true', 'PUT', value);
    if (prior) {
      if (!prior.patch || !prior.evidence || prior.evidence.digest !== hash(prior.patch))
        throw Error('Missing correction evidence');
      const raw = Buffer.from(prior.patch).toString('base64');
      for (let at = 0; at < raw.length; at += 46000)
        await put('input-' + id + '-' + at / 46000, { content: raw.slice(at, at + 46000) });
    }
    await put('ticket-' + id, { ...ticket, prior: prior?.evidence });
    return id;
  }

  async read(id: string): Promise<Run> {
    if (!uuid.test(id)) throw Error('Invalid run ID');
    const { runs } = await this.api<{ runs: Run[] }>('/' + this.automation + '/runs');
    const found = runs.find((r) => r.id === id);
    if (!found) throw Error('Missing OpenHands run');
    const run: Run = {
      id,
      status: found.status,
      started_at: found.started_at,
      completed_at: found.completed_at,
    };
    if (run.status !== 'COMPLETED') return run;
    const evidence = await this.get<Evidence>('result-' + id);
    if (
      !evidence ||
      evidence.run !== id ||
      !Number.isInteger(evidence.chunks) ||
      evidence.chunks < 1 ||
      evidence.chunks > 31
    )
      return run;
    let raw = '';
    for (let i = 0; i < evidence.chunks; i++) {
      const chunk = await this.get<{ content: string }>(`patch-${id}-${i}`);
      if (!chunk || typeof chunk.content !== 'string' || chunk.content.length > 46000) return run;
      raw += chunk.content;
    }
    const patch = Buffer.from(raw, 'base64').toString('utf8');
    if (!patch || Buffer.byteLength(patch) > 1048576 || hash(patch) !== evidence.digest) return run;
    return { ...run, patch, evidence };
  }

  async phase(id: string) {
    const step = (await this.get<{ name: string }>('phase-' + id))?.name;
    return step &&
      [
        'Preparing',
        'Implementation',
        'Validating patch',
        'Independent review',
        'Correcting review findings',
      ].includes(step)
      ? step
      : 'Preparing';
  }

  async cancel(id: string) {
    if (!uuid.test(id)) throw Error('Invalid run ID');
    await this.api('/runs/' + id + '/cancel', 'POST', {});
  }
}
