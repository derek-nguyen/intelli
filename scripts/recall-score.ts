// Trusted side. Read the answer key only after both isolated runs have exited.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Note } from '../server/markdown.ts';

export interface Question {
  suite: string;
  scope: string;
  expected: string[];
  terms: string[];
  k: number;
}
export interface Row {
  ms: number;
  hits: number[][];
}
type Run = Record<string, Row[]>;

export function grade(notes: Note[], q: Question, row: Row) {
  assert(Number.isSafeInteger(row.ms) && row.ms >= 0 && row.ms <= 30000);
  assert(Array.isArray(row.hits) && row.hits.length <= 220);
  let rank = 0,
    evidence = 0;
  const seen = new Set<string>();
  row.hits.forEach((pair, i) => {
    assert(Array.isArray(pair) && pair.length === 2 && pair.every(Number.isSafeInteger));
    const [n, p] = pair;
    const note = notes[n];
    assert(note?.document.passages[p] && !seen.has(pair.join(':')));
    seen.add(pair.join(':'));
    if (!q.expected.includes(note.path)) return;
    rank ||= i + 1;
    const window = note.document.passages
      .slice(Math.max(0, p - 2), p + 3)
      .map((x) => x.text)
      .join(' ')
      .toLowerCase();
    if (q.terms.every((t) => window.includes(t.toLowerCase()))) evidence ||= i + 1;
  });
  const negative = !q.expected.length;
  const passed = negative ? !row.hits.length : evidence > 0 && evidence <= q.k;
  return { rank, evidence, negative, passed, ms: row.ms, hits: row.hits.length, wording: q.terms.length > 0 };
}
type Grade = ReturnType<typeof grade>;

function summary(rows: Grade[]) {
  const n = (test: (r: Grade) => boolean) => rows.filter(test).length;
  const answerable = n((r) => !r.negative);
  const latency = rows.map((r) => r.ms).sort((a, b) => a - b);
  const top = (k: number) => n((r) => r.rank > 0 && r.rank <= k);
  return {
    cases: rows.length,
    passed: n((r) => r.passed),
    answerable,
    candidates: n((r) => !!r.rank),
    top1: top(1),
    top3: top(3),
    top10: top(10),
    mrr: Number((rows.reduce((s, r) => s + (r.rank ? 1 / r.rank : 0), 0) / Math.max(1, answerable)).toFixed(4)),
    evidence3: n((r) => r.evidence > 0 && r.evidence <= 3),
    wording: n((r) => r.wording),
    supported: n((r) => r.wording && r.passed),
    negatives: rows.length - answerable,
    abstained: n((r) => r.negative && r.passed),
    verifiedSpans: rows.reduce((sum, r) => sum + r.hits, 0),
    p95ms: latency[Math.ceil(latency.length * 0.95) - 1],
  };
}

export function compare(a: Grade[], b: Grade[]) {
  assert(a.length && a.length === b.length);
  const count = (f: (x: Grade, y: Grade) => boolean) => a.filter((x, i) => f(x, b[i])).length;
  return {
    before: summary(a),
    after: summary(b),
    gained: count((x, y) => !x.passed && y.passed),
    lost: count((x, y) => x.passed && !y.passed),
    lostCandidates: count((x, y) => !!x.rank && !y.rank),
    demoted: count((x, y) => !!x.rank && y.rank > x.rank),
  };
}

export function evaluate(notes: Note[], cases: Question[], base: Run, head: Run) {
  const indices = cases.map((_, i) => i);
  const development = indices.filter((i) => cases[i].suite === 'development');
  const fresh = indices.filter((i) => cases[i].suite === 'fresh');
  const indirect = indices.filter((i) => cases[i].suite === 'indirect');
  const questions = [...cases];
  const native = development.map((i) =>
    cases[i].scope === 'wiki' ? questions.push({ ...cases[i], scope: 'compiled' }) - 1 : i
  );
  const groups = { development, native, fresh, indirect, validation: [...fresh, ...indirect] };
  const scores = (rows: Row[]) => {
    assert(Array.isArray(rows) && rows.length === questions.length);
    return rows.map((row, i) => grade(notes, questions[i], row));
  };
  const reports: Record<string, Record<string, ReturnType<typeof compare>>> = {};
  let regression = false;
  assert(base.nearby && head.nearby && (!base.expanded || head.expanded));
  for (const mode of head.expanded ? ['nearby', 'expanded'] : ['nearby']) {
    const a = scores(base[mode] ?? base.nearby),
      b = scores(head[mode]);
    reports[mode] = {};
    for (const [name, ids] of Object.entries(groups)) {
      const result = compare(
        ids.map((i) => a[i]),
        ids.map((i) => b[i])
      );
      if (result.lost || result.lostCandidates) regression = true;
      reports[mode][name] = result;
    }
  }
  return { regression, reports };
}

function receiptFields(value: unknown, required: readonly string[], optional: readonly string[] = []) {
  assert(value !== null && typeof value === 'object' && !Array.isArray(value));
  const prototype = Object.getPrototypeOf(value);
  assert(prototype === Object.prototype || prototype === null);
  const fields: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(value)) {
    assert(typeof key === 'string' && (required.includes(key) || optional.includes(key)));
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    assert(descriptor && descriptor.enumerable && 'value' in descriptor);
    fields[key] = descriptor.value;
  }
  for (const key of required) assert(Object.hasOwn(fields, key));
  return fields;
}

function receiptCount(value: unknown, maximum: number): number {
  assert(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= maximum);
  return value;
}

function receiptSummary(value: unknown, size: number) {
  const counts = [
    'cases', 'passed', 'answerable', 'candidates', 'top1', 'top3', 'top10',
    'evidence3', 'wording', 'supported', 'negatives', 'abstained',
  ] as const;
  const fields = receiptFields(value, [...counts, 'verifiedSpans', 'p95ms', 'mrr']);
  const stats = {} as Record<(typeof counts)[number], number>;
  for (const key of counts) stats[key] = receiptCount(fields[key], size);
  receiptCount(fields.verifiedSpans, size * 220);
  receiptCount(fields.p95ms, 30000);
  const { mrr } = fields;
  assert(typeof mrr === 'number' && Number.isFinite(mrr) && mrr >= 0 && mrr <= 1);
  assert(stats.cases === size && stats.answerable + stats.negatives === size);
  assert(stats.top1 <= stats.top3 && stats.top3 <= stats.top10 && stats.top10 <= stats.candidates);
  assert(stats.candidates <= stats.answerable && stats.evidence3 <= stats.top3);
  assert(stats.abstained <= stats.negatives && stats.abstained <= stats.passed);
  assert(stats.passed - stats.abstained <= stats.candidates);
  assert(stats.supported <= stats.wording && stats.supported <= stats.passed);
  return stats;
}

export function verifyComparison(
  record: unknown,
  request: { number: number; task: string; base: string; head: string },
  pins: { suite: string; harness: string; sizes: Record<string, number> }
): boolean {
  try {
    const identity = ['number', 'task', 'base', 'head'] as const;
    const receipt = receiptFields(record, [
      ...identity, 'kind', 'suite', 'harness', 'baseline_retries', 'regression', 'reports',
    ], ['baseline_cached', 'at']);
    for (const key of identity) assert(receipt[key] === request[key]);
    assert(receipt.kind === 'factory' && receipt.suite === pins.suite && receipt.harness === pins.harness);
    const retries = receiptCount(receipt.baseline_retries, 1);
    if (Object.hasOwn(receipt, 'baseline_cached')) {
      assert(typeof receipt.baseline_cached === 'boolean' && (!receipt.baseline_cached || retries === 0));
    }
    if (Object.hasOwn(receipt, 'at')) {
      const { at } = receipt;
      assert(typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(at));
      assert(Number.isFinite(Date.parse(at)));
      const date = at.slice(0, 10);
      assert(new Date(date).toISOString().slice(0, 10) === date);
    }

    const reports = receiptFields(receipt.reports, ['nearby'], ['expanded']);
    const groups = Object.keys(pins.sizes);
    assert(groups.length > 0);
    let regression = false;
    for (const report of Object.values(reports)) {
      const results = receiptFields(report, groups);
      for (const name of groups) {
        const size = pins.sizes[name];
        assert(Number.isSafeInteger(size) && size > 0);
        const result = receiptFields(results[name], [
          'before', 'after', 'gained', 'lost', 'lostCandidates', 'demoted',
        ]);
        const before = receiptSummary(result.before, size);
        const after = receiptSummary(result.after, size);
        const gained = receiptCount(result.gained, size);
        const lost = receiptCount(result.lost, size);
        const lostCandidates = receiptCount(result.lostCandidates, size);
        receiptCount(result.demoted, size);
        assert(before.answerable === after.answerable && before.wording === after.wording);
        assert(after.passed - before.passed === gained - lost);
        assert(lost <= before.passed && gained <= size - before.passed);
        assert(lostCandidates <= before.candidates && lostCandidates <= after.answerable - after.candidates);
        assert(lostCandidates >= before.candidates - after.candidates);
        if (lost > 0 || lostCandidates > 0) regression = true;
      }
    }
    assert(receipt.regression === regression);
    return !regression;
  } catch {
    // Never expose private receipt values, group names or assertion details.
    throw new Error('Invalid comparison receipt');
  }
}

if (import.meta.main) {
  const read = (name: string) => JSON.parse(readFileSync(name, 'utf8'));
  const [notes, suite, base, head] = process.argv.slice(2);
  const score = evaluate(read(notes), read(suite).cases, read(base), read(head));
  process.stdout.write(JSON.stringify(score));
}
