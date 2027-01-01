import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';

type Note = {id:string; noteId?:string; key?:string; path:string; title:string; raw:string; updated?:string};
type Snapshot = {format:number; personal:boolean; revision:string; notes:Note[]};
const [socket, directory, assets, ownerFile, host] = process.argv.slice(2);
const owner = readFileSync(ownerFile,'utf8').trim();
if (!owner || !host) throw Error('Missing identity configuration');
const file = join(directory,'library.json');
function indexKey({path,key}: Note) {
  // Older snapshots contain only the path.
  if (key) return key;
  return createHash('sha256').update(path).digest('hex').slice(0, 24);
}

function describe(note: Note) {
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
  const item = {id, ...(note.noteId && {noteId:note.noteId}), key:indexKey(note), title, path, type, topics, source, updated};
  return {item, folders, title:title.toLowerCase(), path:path.toLowerCase(),
    bodyStart:header?.[0].length ?? 0, raw, text:raw.toLowerCase()};
}

export type LibraryItem = Entry['item'] & {excerpt: string};
export type LibraryList = NonNullable<ReturnType<typeof listing>>;
type Entry = ReturnType<typeof describe>;
function excerpt(entry: Entry, words: string[]) {
  const start = entry.bodyStart;
  const hit = words.map(word => entry.text.indexOf(word, start)).find(index => index >= 0);
  const from = hit === undefined ? start : Math.max(start, hit - 60);
  let sample = entry.raw.slice(from, from + 450);
  if (from === start) sample = sample.replace(/^\s*#\s+[^\n]*\n/, '');
  sample = sample.replace(/\s+/g,' ').trim();
  return (from > start ? '…' : '') + sample.slice(0,180) + (sample.length > 180 ? '…' : '');
}

function load() {
  const {format,revision,notes,personal}: Snapshot = JSON.parse(readFileSync(file,'utf8'));
  if (format!==3 || personal!==true) throw Error('Personal snapshot required');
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
    personal,
    folders:[...new Set(index.flatMap(n=>n.folders.slice(0,1)))].sort(),
    collections:[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([path,count])=>({path,count})),
    types:[...new Set(index.map(n=>n.item.type))].sort(),
    topics:[...new Set(index.flatMap(n=>n.item.topics))].sort(),
    size:index.length
  };
  const byId = new Map<string,Note>();
  for (const note of notes) {
    note.key = indexKey(note);
    byId.set(note.id,note);
    if (note.noteId) {
      if (byId.has(note.noteId)) throw Error('Duplicate note UUID');
      byId.set(note.noteId,note);
    }
  }
  return {revision,index,facets,byId};
}

function rank(n: Entry, query: string, words: string[]) {
  if (!query) return 0;
  if (n.title === query) return 100;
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

function listing(snapshot: ReturnType<typeof load>, params: URLSearchParams) {
  const {revision,index,facets} = snapshot;
  const q = (params.get('q') ?? '').trim().toLowerCase();
  const folder = params.get('folder'), type = params.get('type'), topic = params.get('topic');
  const since = params.get('since'), sort = params.get('sort');
  const offset = Number(params.get('offset') || 0);
  const words = [...new Set(q.split(/\s+/).filter(Boolean))];
  if (!Number.isSafeInteger(offset) || offset < 0 || q.length > 200) return;
  const keys = params.get('keys');
  const order = keys === null ? null : new Map(keys.split(',').map((id,i)=>[id,i]));
  const matches = [];
  for (const entry of index) {
    const n = entry.item;
    if ((folder && !n.path.startsWith(folder+'/')) || (type && type!==n.type)
      || (topic && !n.topics.includes(topic)) || (since && (!n.updated || n.updated < since))
      || (order && !order.has(n.key))) continue;
    const score = rank(entry,q,words);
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
let current: ReturnType<typeof load> | undefined;
let stamp = '';
const server = createServer((req,res) => {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  function reply(status:number, body:string|Buffer='', type='text/plain') {
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8'});
    res.end(body);
  }
  const h=req.headers;
  if (h.host!=='localhost' || h['x-forwarded-host']!==host || h['x-forwarded-proto']!=='https'
    || h['tailscale-user-login']!==owner || h['tailscale-funnel-request']!==undefined
    || (h.origin!==undefined && h.origin!=='https://'+host)) return reply(403,'Private workspace');
  if (req.method!=='GET') return reply(405);
  try {
    const url=new URL(req.url!, 'https://'+host);
    if (url.origin !== 'https://' + host || !req.url?.startsWith('/') || req.url.startsWith('//')) return reply(400);
    // Serve may strip the mount prefix before forwarding to this private socket.
    const path = url.pathname.replace(/^\/knowledge(?=\/|$)/, '') || '/';
    if (path==='/') return reply(200,readFileSync(join(assets,'library.html')),'text/html');
    if (h['sec-fetch-site'] && !['same-origin','none'].includes(h['sec-fetch-site'])) return reply(403);
    if (path==='/library.js' || path==='/library.css') {
      return reply(200,readFileSync(join(assets,path)),path.endsWith('.js')?'text/javascript':'text/css');
    }
    if (path === '/fonts/fira-code.woff2' || path === '/fonts/plus-jakarta-sans.woff2') {
      return reply(200,readFileSync(join(assets,path)),'font/woff2');
    }
    const match = /^\/(note|download)\/([a-f0-9]{64}|[a-f0-9-]{36})$/.exec(path);
    if (path !== '/list' && !match) return reply(404);
    const stat = statSync(file);
    const next = stat.ino + ':' + stat.mtimeMs;
    if (!current || stamp!==next) {
      current=load();
      stamp=next;
    }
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
    return reply(200,JSON.stringify({note,revision,paths:index.map(({item})=>[item.path,item.noteId ?? item.id])}),'application/json');
  } catch { reply(503,'Library unavailable'); }
});
rmSync(socket,{force:true});
server.listen(socket);
