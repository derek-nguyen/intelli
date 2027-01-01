import { RE2JS } from 're2js';
import { z } from 'zod';
import { createHmac } from 'node:crypto';
import { id, Problem } from './contracts.ts';
import { type Encoder } from './embedding.ts';
import type { Note, Passage } from './markdown.ts';

const paging = {
  limit: z.number().int().min(1).max(100).default(20),
  cursor: z.string().max(140).optional(),
};
const query = z.string().trim().min(1).max(512);
export const searchInput = z.strictObject({
  ...paging,
  query,
  pattern: z.string().min(1).max(256).optional(),
  scope: z.enum(['compiled', 'inbox', 'sources', 'all']).default('compiled'),
  context: z.literal('nearby').optional(),
  recall: z.literal('expanded').optional(),
});
export const noteInput = z.strictObject({
  ...paging,
  id,
  revision: z
    .string()
    .regex(/^[0-9a-f]{40}$/)
    .optional(),
  asOf: z.iso.datetime().optional(),
  view: z.enum(['content', 'history', 'links', 'impact', 'markdown']).default('content'),
  query: query.optional(),
  pattern: searchInput.shape.pattern,
});
export type Search = z.infer<typeof searchInput>;
export function expression({ query, pattern }: Pick<Search, 'query' | 'pattern'>) {
  if (pattern !== undefined && !pattern.trim()) throw new Problem('invalid_input');
  try {
    return RE2JS.compile(pattern ?? RE2JS.quote(query), RE2JS.CASE_INSENSITIVE);
  } catch {
    throw new Problem('invalid_input');
  }
}
export function page<T>(
  items: T[],
  args: { limit: number; cursor?: string },
  token: string,
  context: unknown
) {
  const binding = JSON.stringify(context);
  const sign = (offset: number) =>
    offset +
    '.' +
    createHmac('sha256', token)
      .update(binding + '|' + offset)
      .digest('base64url');
  const offset = args.cursor === undefined ? 0 : Number(args.cursor.split('.')[0]);
  if (
    args.cursor !== undefined &&
    (!Number.isSafeInteger(offset) || offset < 1 || offset >= items.length || sign(offset) !== args.cursor)
  )
    throw new Problem('invalid_input');
  const end = offset + args.limit;
  return { items: items.slice(offset, end), nextCursor: end < items.length ? sign(end) : null };
}
export function identity(n: Note) {
  return {
    id: n.id,
    version: n.version,
    revision: n.revision,
    path: n.path,
    title: n.document.title,
    recorded: new Date(n.recorded).toISOString(),
    source: n.document.source,
    date: n.document.date,
    conflicting: n.document.conflicting,
  };
}
interface Candidate {
  key: string;
  note: Note;
  passage: Passage;
}
type Match = { candidate: Candidate; score: number; field?: string; bodyMatched?: boolean };
const rank = (matches: Match[]) =>
  matches.sort((a, b) => b.score - a.score || a.candidate.key.localeCompare(b.candidate.key)).slice(0, 100);
class ScanByteLimit extends Error {}
class ScanDeadline extends Error {}

function regexRank(regex: RE2JS, entries: Candidate[], maxBytes: number, deadline: number, args: Search) {
  const literal = args.pattern === undefined && !/[^\x00-\x7f]/.test(args.query) &&
    regex.pattern() === RE2JS.quote(args.query) && regex.flags() === RE2JS.CASE_INSENSITIVE
    ? args.query.toLowerCase() : undefined;
  const results: Match[] = [];
  for (const candidate of entries) {
    const {
      passage: p,
      note: { document: d },
    } = candidate;
    let best: Match | undefined;
    let bodyMatched = false;
    const values: [string, string][] = [
      ['heading', p.heading],
      ['body', p.text],
    ];
    if (p === d.passages[0])
      values.push(['title', d.title], ...d.aliases.map((s): [string, string] => ['alias', s]));
    for (const [field, value] of values) {
      maxBytes -= Buffer.byteLength(value);
      if (maxBytes < 0) throw new ScanByteLimit();
      if (performance.now() > deadline) throw new ScanDeadline();
      // For ASCII literals, a lowercase miss rules out a match except for
      // RE2's long S and Kelvin folds. Let RE2 resolve Unicode hit offsets.
      const offset = literal === undefined ? undefined : value.toLowerCase().indexOf(literal);
      if (offset === -1 && !/[\u017f\u212a]/.test(value)) continue;
      let start: number, exact: boolean;
      if (offset !== undefined && !/[^\x00-\x7f]/.test(value)) {
        start = offset;
        exact = args.query.length === value.length;
      } else {
        const m = regex.matcher(value);
        if (!m.find()) continue;
        start = m.start();
        exact = start === 0 && m.end() === value.length;
      }
      if (field === 'body') bodyMatched = true;
      const priority = field === 'body' ? 1 : field === 'heading' ? 2 : exact ? 4 : 3;
      const score = priority + 1 / (start + 2);
      if (!best || score > best.score) best = { candidate, score, field };
    }
    if (best) results.push({ ...best, bodyMatched });
  }
  if (performance.now() > deadline) throw new ScanDeadline();
  return rank(results);
}
const filler = new Set((
  'the and for from with into about that this these those there here what which when where why how who whom whose ' +
  'are was were has have had does did can could would should will may might please tell show find give get any ' +
  'our your their its not but also all some more most much many than then such been being you they she his her ' +
  'them him hers ours yours theirs itself myself yourself ourselves themselves anyone someone anything ' +
  'something everything nothing each every both either neither other another only just still yet ever ' +
  'before after during since until over under between through out off too very really exactly related ' +
  'regarding concerning according know want need looking look search explain describe summarize mention ' +
  'mentioned include includes including contain contains information details detail answer question ' +
  'note notes document documents documented record records recorded reference references referenced ' +
  'source sources evidence passage passages text wording context say says said state states stated ' +
  'mentioning mentions describe describes described discuss discusses discussed specify specifies ' +
  'specified indicate indicates indicated confirm confirms confirmed provide provides provided ' +
  'available relevant specific particular about whether else anywhere somewhere based per within ' +
  'found listed written given using used point points refer refers referring read see seen known'
).split(' '));
async function semanticRank(
  model: Encoder,
  { query, recall }: Search,
  entries: Candidate[],
  vectors: Map<string, number[]>
) {
  const q = await model.encode(query);
  if (q.length !== model.dimensions || !q.every(Number.isFinite)) throw Error('model');
  const hits: Match[] = [];
  const extras: (Match & { support: number })[] = [];
  const wanted = recall === 'expanded'
    ? [...terms(query)]
        .map((term) => ({ term, length: [...term].length }))
        .filter(({ term, length }) => length >= 3 && !filler.has(term))
    : [];
  // Two incidental words in a longer question are weak evidence. Weight distinct terms
  // by Unicode length so short qualifiers cannot replace the principal subject.
  const total = wanted.reduce((sum, t) => sum + t.length, 0);
  for (const candidate of entries) {
    const vector = vectors.get(candidate.passage.fingerprint);
    if (!vector || vector.length !== q.length) throw Error('index');
    const score = vector.reduce((sum, n, i) => sum + n * q[i], 0);
    if (!Number.isFinite(score)) throw Error('index');
    if (score >= 0.4) hits.push({ candidate, score });
    else if (score >= 0.25 && wanted.length >= 2) {
      const body = terms(candidate.passage.text);
      if (!wanted.some(({ term }) => body.has(term))) continue;
      const metadata = terms(candidate.note.document.title + ' ' + candidate.passage.heading);
      let support = 0;
      let covered = 0;
      for (const { term, length } of wanted) {
        if (body.has(term) || metadata.has(term)) {
          support++;
          covered += length;
        } else if (/\p{N}/u.test(term)) {
          // A missing number or identifier cannot be inferred from surrounding words.
          covered = 0;
          break;
        }
      }
      if (support >= 2 && covered * 4 >= total * 3) extras.push({ candidate, score, support });
    }
  }
  extras.sort((a, b) => b.support - a.support || b.score - a.score || a.candidate.key.localeCompare(b.candidate.key));
  return rank(hits).concat(extras.slice(0, 20));
}
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().trim();
const terms = (value: string) => new Set(normalize(value).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);

function nearbyRank(matches: Match[], query: string) {
  const wording = normalize(query);
  const wanted = terms(query);
  const matchingTerms = (value: string) => [...terms(value)].filter((term) => wanted.has(term));
  const notes = new Map<string, { title: string[]; covered: Set<string> }>();
  // Only fused hits contribute evidence. Repeated passages cannot inflate document frequency.
  const evidence = matches.map((hit) => {
    const { note, passage } = hit.candidate;
    let group = notes.get(note.id);
    if (!group) {
      const title = matchingTerms(note.document.title);
      group = { title, covered: new Set(title) };
      notes.set(note.id, group);
    }
    const heading = matchingTerms(passage.heading);
    const body = matchingTerms(passage.text);
    for (const term of heading) group.covered.add(term);
    for (const term of body) group.covered.add(term);
    return { hit, group, heading, body };
  });
  const frequency = new Map<string, number>();
  for (const { covered } of notes.values()) {
    for (const term of covered) frequency.set(term, (frequency.get(term) ?? 0) + 1);
  }
  const weights = new Map<string, number>();
  let total = 0;
  for (const term of wanted) {
    const weight = 1 + 2 * Math.log((notes.size + 1) / ((frequency.get(term) ?? 0) + 1));
    weights.set(term, weight);
    total += weight;
  }
  const coverage = (present: Iterable<string>) => {
    let sum = 0;
    for (const term of present) sum += weights.get(term) ?? 0;
    return sum / Math.max(1, total);
  };
  const queryCount = Math.max(1, wanted.size);
  const noteBonus = new Map<string, number>();
  for (const [id, group] of notes) {
    noteBonus.set(
      id,
      0.003 * (group.title.length / queryCount) +
        0.002 * coverage(group.title) +
        0.002 * coverage(group.covered)
    );
  }
  // Shared coverage promotes the note; local evidence selects its strongest passage.
  for (const { hit, heading, body } of evidence) {
    const { note, passage } = hit.candidate;
    hit.score +=
      (normalize(note.document.title) === wording ? 0.004 : 0) +
      (noteBonus.get(note.id) ?? 0) +
      0.002 * (heading.length / queryCount) +
      0.001 * coverage(heading) +
      0.001 * coverage(body) +
      (wording && normalize(passage.text).includes(wording) ? 0.001 : 0);
  }
  // Assign repeat discounts in strongest-first order across the entire fused union.
  const seen = new Map<string, number>();
  matches.sort((a, b) => b.score - a.score || a.candidate.key.localeCompare(b.candidate.key));
  for (const hit of matches) {
    const id = hit.candidate.note.id;
    const previous = seen.get(id) ?? 0;
    hit.score /= 1 + 0.25 * previous;
    seen.set(id, previous + 1);
  }
}

function neighbors(note: Note, passage: Passage) {
  const passages = note.document.passages;
  const index = passages.indexOf(passage);
  return passages
    .slice(Math.max(0, index - 2), index + 3)
    .filter((p) => p !== passage)
    .map(({ heading, start, end, text }) => ({ heading, start, end, text }));
}

export async function hybrid(
  notes: Note[],
  args: Search,
  model: Encoder,
  vectors: Map<string, number[]> | null,
  regex = expression(args),
  limits = { bytes: 16 * 1024 * 1024, ms: 500 }
) {
  const entries = notes
    .filter(
      ({ document }) =>
        args.scope === 'all' ||
        (document.scope === args.scope &&
          (args.scope !== 'compiled' || document.noteType !== 'generated-housekeeping'))
    )
    .flatMap((note) =>
      note.document.passages.map((passage) => ({
        note,
        passage,
        key: [note.id, note.revision, passage.start, passage.end].join(':'),
      }))
    );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const semantic = vectors
    ? Promise.race([
        semanticRank(model, args, entries, vectors),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(Error('timeout')), 10000);
        }),
      ]).finally(() => clearTimeout(timer))
    : Promise.reject(Error('index'));
  const results = await Promise.allSettled([
    semantic,
    Promise.resolve().then(() => regexRank(regex, entries, limits.bytes, performance.now() + limits.ms, args)),
  ]);
  const branches = {
    semantic: results[0].status === 'fulfilled' ? 'ok' : 'model_or_index_unavailable',
    regex: results[1].status === 'fulfilled' ? 'ok' : 'scan_unavailable',
  };
  if (results.every((r) => r.status === 'rejected')) throw new Problem('unavailable');
  const hits = new Map<string, Match & { matchedBy: string[] }>();
  results.forEach((r, branch) => {
    if (r.status === 'rejected') return;
    r.value.forEach(({ candidate, field, bodyMatched }, i) => {
      const hit = hits.get(candidate.key) ?? { candidate, score: 0, matchedBy: [] as string[] };
      hit.score += 1 / (61 + i);
      hit.matchedBy.push(branch === 0 ? 'semantic' : 'regex');
      if (field) hit.field = field;
      if (bodyMatched) hit.bodyMatched = true;
      hits.set(candidate.key, hit);
    });
  });
  const fused = [...hits.values()];
  if (args.context === 'nearby') nearbyRank(fused, args.query);
  const items = fused
    .sort((a, b) => b.score - a.score || a.candidate.key.localeCompare(b.candidate.key))
    .map(({ candidate: { note, passage }, matchedBy, field, bodyMatched }) => ({
      ...identity(note),
      ...(args.context === 'nearby' ? { context: neighbors(note, passage) } : {}),
      matchedBy,
      regexField: field,
      heading: passage.heading,
      start: passage.start,
      end: passage.end,
      text: passage.text,
      citations: note.document.links.filter((l) => l.id),
      metadataOnly: passage.text === '' || (matchedBy.length === 1 && !!field && !bodyMatched),
    }));
  return {
    items,
    branches,
    // Internal evaluator detail only. The public response selects items, status and branches.
    ...(results[1].status === 'rejected' && {
      regexFailure: results[1].reason instanceof ScanByteLimit ? 'regex_byte_limit'
        : results[1].reason instanceof ScanDeadline ? 'regex_deadline' : 'regex_scan_error',
    }),
    status: results.every((r) => r.status === 'fulfilled') ? 'complete' : 'degraded',
  };
}
