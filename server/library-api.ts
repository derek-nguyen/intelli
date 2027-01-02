import { fromMarkdown } from 'mdast-util-from-markdown';
import type { RootContent } from 'mdast';
import { createServer } from 'node:http';

export type ReaderNote = {id:string; noteId:string; key:string; path:string; title:string; raw:string; updated:string};

function describe(note: ReaderNote) {
  const {path, id, title, raw, updated} = note;
  // Extract plain scalar fields and tag lists. Never evaluate Markdown or YAML.
  const header = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw.slice(0, 8192));
  const fields = new Map<string,string[]>();
  let field = '';
  for (const line of (header?.[1] ?? '').split(/\r?\n/)) {
    const pair = /^([\w-]+):\s*(.*)$/.exec(line);
    if (pair) field = pair[1].toLowerCase();
    else if (!/^\s*-\s+/.test(line)) { field = ''; continue; }
    const value = pair ? pair[2] : line.replace(/^\s*-\s+/, '');
    if (!field || !value) continue;
    const values = value.replace(/^\[|\]$/g, '').split(',').map(v => v.trim().replace(/^['"]|['"]$/g, ''))
      .filter(v => v.length > 0 && v.length <= 100);
    fields.set(field, [...fields.get(field) ?? [], ...values]);
  }
  const folders = path.split('/').slice(0,-1);
  const category = folders.at(-1) ?? 'Note';
  const type = fields.get('type')?.[0] || category.replace(/[-_]/g, ' ').replace(/^./, ch => ch.toUpperCase());
  const topics = [...new Set(['topic','topics','tags'].flatMap(key => fields.get(key) ?? []))];
  const source = fields.get('author')?.[0] || fields.get('source')?.[0];
  const item = {id, noteId:note.noteId, key:note.key, title, path, type, topics, source, updated};
  return {item, folders, title:title.toLowerCase(), path:path.toLowerCase(),
    bodyStart:header?.[0].length ?? 0, raw, text:raw.toLowerCase()};
}

export type LibraryItem = Entry['item'] & {excerpt: string};
export type LibraryList = NonNullable<ReturnType<typeof listing>>;
type Entry = ReturnType<typeof describe>;
// Render only the text of a bounded passage on the requested page. Keep the
// original Markdown for matching, reading and downloading.
function prose(node: RootContent): string {
  if (node.type === 'text' || node.type === 'inlineCode') return node.value;
  if (node.type === 'break') return ' ';
  if (!('children' in node)) return '';
  const inline = ['paragraph', 'heading', 'link', 'strong', 'emphasis'].includes(node.type);
  return node.children.map(prose).join(inline ? '' : ' ');
}

function excerpt(entry: Entry, words: string[]) {
  const start = entry.bodyStart;
  const hit = words.map(word => entry.text.indexOf(word, start)).find(index => index >= 0);
  const from = Math.max(start, (hit ?? start) - 512);
  const sample = entry.raw.slice(from, from + 4096);
  const blocks = fromMarkdown(sample).children;
  if (from === start && blocks[0]?.type === 'heading' && blocks[0].depth === 1) blocks.shift();
  const text = blocks.map(prose).join('\n')
    .replace(/!?\[\[([^\]\n]+)\]\]/g, (_, target:string) => target.split('|').at(-1)!)
    .replace(/https?:\/\/\S+/gi, '')
    .split(/\r?\n/)
    .filter(line => !/[─-╿]|[-=+|_]{3,}|^\s*\|.*\|\s*$/.test(line))
    .join(' ').replace(/\s+/g,' ').trim();
  const lower = text.toLowerCase();
  const match = words.map(word => lower.indexOf(word)).find(index => index >= 0);
  const offset = Math.max(0, (match ?? 0) - 60);
  if (!text) return '';
  return (offset || from > start ? '…' : '') + text.slice(offset,offset+180).trim() +
    (text.length > offset+180 ? '…' : '');
}

export function buildIndex(revision:string, notes:ReaderNote[]) {
  const index = notes.map(describe).sort((a,b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path));
  const counts = new Map<string,number>();
  for (const {folders} of index) {
    let name = '';
    for (const part of folders) {
      name = name ? name+'/'+part : part;
      counts.set(name,(counts.get(name) ?? 0)+1);
    }
  }
  const facets = {
    personal:true,
    folders:[...new Set(index.flatMap(n=>n.folders.slice(0,1)))].sort(),
    collections:[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([path,count])=>({path,count})),
    types:[...new Set(index.map(n=>n.item.type))].sort(),
    topics:[...new Set(index.flatMap(n=>n.item.topics))].sort(),
    size:index.length
  };
  const byId = new Map<string,ReaderNote>();
  for (const note of notes) {
    if (byId.has(note.id) || byId.has(note.noteId)) throw Error('Duplicate note identity');
    byId.set(note.id,note);
    byId.set(note.noteId,note);
  }
  return {revision,index,facets,byId};
}

function rank(n: Entry, query: string, words: string[], phrase: RegExp) {
  if (!query) return 0;
  if (n.title === query) return 100;
  if (phrase.test(n.title)) return 98;
  if (phrase.test(n.path)) return 96;
  if (phrase.test(n.text)) return 94;
  if (n.title.includes(query)) return 90;
  if (n.path.includes(query)) return 80;
  let weight = 0;
  for (const word of words) {
    if (n.title.includes(word)) weight += 6;
    else if (n.path.includes(word)) weight += 3;
    else if (n.text.includes(word)) weight++;
    else return -1;
  }
  return weight / words.length + (n.text.includes(query) ? 2 : 0);
}

function listing(snapshot: ReturnType<typeof buildIndex>, params: URLSearchParams) {
  const {revision,index,facets} = snapshot;
  const q = (params.get('q') ?? '').trim().toLowerCase();
  const folder = params.get('folder'), type = params.get('type'), topic = params.get('topic');
  const since = params.get('since'), sort = params.get('sort');
  const offset = Number(params.get('offset') || 0);
  const words = [...new Set(q.split(/\s+/).filter(Boolean))];
  if (!Number.isSafeInteger(offset) || offset < 0 || q.length > 200) return;
  const keys = params.get('keys');
  const order = keys === null ? null : new Map(keys.split(',').map((id,i)=>[id,i]));
  // Literal Unicode word boundaries let partial queries match without tying
  // an entire word with a prefix of an unrelated word.
  const literal = q.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&');
  const phrase = new RegExp('(?:^|[^\\p{L}\\p{M}\\p{N}])' + literal + '(?![\\p{L}\\p{M}\\p{N}])','u');
  const matches = [];
  for (const entry of index) {
    const n = entry.item;
    if ((folder && !n.path.startsWith(folder+'/')) || (type && type!==n.type)
      || (topic && !n.topics.includes(topic)) || (since && (!n.updated || n.updated < since))
      || (order && !order.has(n.key))) continue;
    const score = rank(entry,q,words,phrase);
    if (score >= 0) matches.push({entry,score});
  }
  // Stable sorting retains alphabetical order for ties, across page boundaries.
  matches.sort((a,b)=>{
    if (sort==='title') return 0;
    if (sort==='updated') return (b.entry.item.updated ?? '').localeCompare(a.entry.item.updated ?? '');
    if (q) return b.score - a.score;
    if (order) return order.get(a.entry.item.key)! - order.get(b.entry.item.key)!;
    return Number(b.entry.item.path==='home.md') - Number(a.entry.item.path==='home.md');
  });
  const items = matches.slice(offset,offset+25).map(({entry})=>({...entry.item,excerpt:excerpt(entry,words)}));
  return {revision, ...facets, items, total:matches.length};
}

export function libraryApi(read:()=>Promise<ReturnType<typeof buildIndex>>) {
  return createServer(async (req,res)=>{
    function reply(status:number,body='',type='text/plain') {
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'private, no-store'});
      res.end(body);
    }
    if (req.method!=='GET') return reply(405);
    try {
      const url=new URL(req.url!, 'http://localhost');
      const path=url.pathname;
      const match = /^\/(note|download)\/([a-f0-9]{64}|[a-f0-9-]{36})$/.exec(path);
      if (path !== '/list' && !match) return reply(404);
      const current=await read();
      const {revision,index,byId}=current;
      if (path==='/list') {
        const data = listing(current, url.searchParams);
        return data ? reply(200,JSON.stringify(data),'application/json') : reply(400);
      }
      const note=match && byId.get(match[2]);
      if (!note) return reply(404,'Note unavailable');
      if (match[1]==='download') {
        if (match[2]!==note.id) return reply(404,'Note unavailable');
        res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(note.path.split('/').pop()!).replace(/'/g,'%27'));
        return reply(200,note.raw,'text/markdown');
      }
      return reply(200,JSON.stringify({note,revision,paths:index.map(({item})=>[item.path,item.noteId])}),'application/json');
    } catch { reply(503,'Library unavailable'); }
  });
}
