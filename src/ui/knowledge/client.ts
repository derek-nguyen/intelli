import type { z } from 'zod';
import type { knowledgeTools, Save } from '../../../server/knowledge.ts';
import { replace, type Change } from './document.ts';

type Output<K extends keyof typeof knowledgeTools> = z.infer<(typeof knowledgeTools)[K]['output']>;
type Result = Output<'get_note'>;
export type Note = Extract<Result, { markdown: string }>;
export type Version = Extract<Result, { items: { version: number }[]; version: number }>['items'][number];
export type Receipt = Output<'get_note_change'>;
export type RecentNotes = {
  items: { id: string; title: string; path: string; recorded: string }[];
  snapshot: string;
  checkedAt: string | null;
  stale: boolean;
};
export type Revision = Extract<Save['edits'][number], { op: 'revise' }>;

// A definitive rejection can be corrected. An interrupted write must retain its exact request ID.
export class Rejected extends Error {}
export function notes(token: string, lock: () => void) {
  async function request<T>(path: string, data?: Save, signal?: AbortSignal): Promise<T> {
    const response = await fetch('/api/' + path, {
      ...(signal && { signal }),
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      cache: 'no-store',
      redirect: 'error',
      ...(data && { method: 'POST', body: JSON.stringify(data) }),
    });
    signal?.throwIfAborted();
    if (response.status === 401 || (response.status === 403 && !data)) lock();
    if (!response.ok) {
      const Failure = [400, 401, 403, 404, 409, 413].includes(response.status) ? Rejected : Error;
      throw new Failure(
        response.status === 409
          ? 'This note changed. Reopen it before making another edit.'
          : [401, 403].includes(response.status)
            ? 'This credential cannot perform that action.'
            : response.status === 404
              ? 'Note or evidence unavailable.'
              : 'Could not complete the request. Check the collection and try again.'
      );
    }
    return response.json();
  }
  async function read(id: string, revision?: string, signal?: AbortSignal) {
    const q = new URLSearchParams({ view: 'markdown' });
    if (revision) q.set('revision', revision);
    const next = () => request<Note>('notes/' + id + '?' + q, undefined, signal);
    const note = await next();
    if (revision && (note.id !== id || note.revision !== revision)) throw Error('Note changed during read.');
    while (note.nextCursor) {
      q.set('cursor', note.nextCursor);
      const page = await next();
      if (page.revision !== note.revision || page.id !== id) throw Error('Note changed during read.');
      note.markdown += page.markdown;
      note.nextCursor = page.nextCursor;
    }
    return note;
  }
  function searchAll(query: string, signal?: AbortSignal) {
    return request<Output<'search_notes'>>(
      'notes?' + new URLSearchParams({ query, scope: 'all', limit: '100' }),
      undefined,
      signal
    );
  }
  return {
    read,
    recent: (signal: AbortSignal) => request<RecentNotes>('recent-notes', undefined, signal),
    async browse(query: string, signal: AbortSignal) {
      const result = await searchAll(query, signal);
      const seen = new Set<string>();
      const items = result.items.filter(({ id }) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      return { ...result, items };
    },
    async search(query: string) {
      const result = await searchAll(query);
      return { ...result, items: [...new Map(result.items.map((item) => [item.id, item])).values()] };
    },
    async history(id: string) {
      const q = new URLSearchParams({ view: 'history', limit: '100' });
      const versions: Version[] = [];
      do {
        const page = await request<{ items: Version[]; nextCursor: string | null }>('notes/' + id + '?' + q);
        versions.push(...page.items);
        if (!page.nextCursor) return versions;
        q.set('cursor', page.nextCursor);
      } while (true);
    },
    async prepare(note: Note, change: Change, reason: string, evidence: Note) {
      const support = await read(evidence.id);
      if (support.revision !== evidence.revision)
        throw Error('Evidence changed. Select it again before saving.');
      const latest = await read(note.id);
      if (
        latest.stale ||
        support.stale ||
        latest.revision !== note.revision ||
        latest.version !== note.version
      )
        throw Error('The note or collection changed. Reopen the note before saving.');
      replace(note.markdown, change);
      const edit: Revision = {
        op: 'revise',
        id: note.id,
        revision: note.revision,
        expectedVersion: note.version,
        evidence: [support.id],
        ...change,
      };
      const save: Save = {
        requestId: crypto.randomUUID(),
        reason,
        hold: false,
        expectedVersion: note.version,
        edits: [edit],
      };
      if (new TextEncoder().encode(JSON.stringify(save)).length > 32768)
        throw Error('This change is too large to publish safely.');
      return save;
    },
    submit: (save: Save) => request<Receipt>('actions/save_notes', save),
    async check(original: Note, save: Save, id: string) {
      const receipt = await request<Receipt>('note-changes/' + id);
      if (receipt.id !== id || receipt.requestId !== save.requestId)
        throw Error('Publication receipt does not match this request.');
      if (receipt.status !== 'verified') return { receipt };
      const publication = receipt.history.at(-1);
      const expected = replace(original.markdown, save.edits[0] as Revision);
      const current = await read(original.id);
      const suffix = current.markdown.slice(expected.length);
      if (
        current.id !== original.id ||
        current.version <= original.version ||
        current.stale ||
        current.revision !== publication?.revision ||
        !publication.ids?.includes(current.id) ||
        !current.markdown.startsWith(expected) ||
        !/^\n\nAmended \d{4}-\d{2}-\d{2} — [^\r\n]+ \(\[\[[^\r\n]+\]\]\)\n$/.test(suffix) ||
        !suffix.includes(' — ' + save.reason + ' (')
      )
        throw Error('Cannot confirm the current revision. Reopen the note to inspect its history.');
      return { receipt, current };
    },
  };
}
export type Client = ReturnType<typeof notes>;
