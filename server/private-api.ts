import { isDeepStrictEqual } from 'node:util';
import type { IncomingMessage } from 'node:http';
import type pg from 'pg';
import { canPropose, canReport, Problem, workspaceEnabled, type Principal } from './contracts.ts';
import { read } from './queries.ts';
import { write } from './actions.ts';
import { knowledge, knowledgeTools, personalSearchResult, grants, key, type KnowledgeTool } from './knowledge.ts';
import { json } from './mcp.ts';

// This list is independent of local reviewer routes and newly installed tools.
const views = ['goals', 'today', 'evidence', 'decisions', 'opportunities', 'income'] as const;
const notes = ['search_notes', 'get_note', 'get_note_change'] as const;

async function capabilities(reader: pg.Pool, writable: boolean, who: Principal, noteWrites:boolean) {
  const tools: string[] = views.map(view => 'get_' + view);
  const operations: string[] = [];
  if (writable && canPropose(who.client)) tools.push('propose_change');
  if (writable && canReport(who.client)) tools.push('record_progress');
  if (who.client.knowledge) {
    const scope = await grants(reader, key(who));
    if (scope.read) {
      tools.push(...notes);
      if (noteWrites && scope.capture) operations.push('capture');
      if (noteWrites && scope.revise) operations.push('revise');
      if (operations.length) tools.push('save_notes');
    }
  }
  return { workspace: workspaceEnabled(), tools, operations, ...(who.client.personal ? {personal:true} : {}) };
}

function query(search: string, id?: string) {
  const args: Record<string, unknown> = Object.create(null);
  if (id) args.id = id;
  for (const [k, v] of new URLSearchParams(search)) {
    if (Object.hasOwn(args, k)) throw new Problem('invalid_input');
    if (k === 'limit' || k === 'year') {
      if (!/^[0-9]+$/.test(v)) throw new Problem('invalid_input');
      args[k] = Number(v);
    } else args[k] = k === 'unassigned' && v === 'true' ? true : v;
  }
  return args;
}

export async function privateApi(
  req: IncomingMessage, reader: pg.Pool, writer: pg.Pool | null, current: () => Principal,
  notePools = {reader,writer}
) {
  const who = current();
  const target = req.url ?? '';
  if (!target.startsWith('/api/v1/') || target.includes('#') || who.client.reviewer)
    throw new Problem('forbidden');
  const [path, ...parts] = target.slice('/api/v1/'.length).split('?');
  async function note(name: KnowledgeTool, input: unknown) {
    const result = await knowledge(notePools.reader, notePools.writer, current, name, input, undefined, true);
    (who.client.personal && name === 'search_notes' ? personalSearchResult : knowledgeTools[name].output).parse(result);
    return result;
  }
  if (req.method === 'GET') {
    const search = parts.join('?');
    if (path === 'capabilities' && !parts.length) return capabilities(notePools.reader, !!writer, who, !!notePools.writer);
    const view = views.find(v => v === path);
    if (view) return read(reader, who, view, query(search));
    if (path === 'notes') return note('search_notes', query(search));
    const match = /^(notes|note-changes)\/([a-zA-Z0-9_-]{1,100})$/.exec(path);
    if (match) return note(match[1] === 'notes' ? 'get_note' : 'get_note_change', query(search, match[2]));
  }
  if (req.method === 'POST' && !parts.length && (writer || notePools.writer)) {
    const body = await json(req);
    if (!isDeepStrictEqual(who, current())) throw new Problem('forbidden');
    if (path === 'actions/save_notes') return note('save_notes', body);
    if (!writer) throw new Problem('forbidden');
    if (path === 'actions/propose_change' && canPropose(who.client))
      return write(writer, current, 'propose_change', body);
    if (path === 'actions/record_progress' && canReport(who.client))
      return write(writer, current, 'record_progress', body);
  }
  throw new Problem('forbidden');
}
