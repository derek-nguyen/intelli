import { createServer } from 'node:http';
import { readFileSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';

type Note = {id:string; path:string; title:string; raw:string};
type Snapshot = {revision:string; notes:Note[]};
const [socket, directory, assets, ownerFile, host] = process.argv.slice(2);
const owner = readFileSync(ownerFile,'utf8').trim();
if (!owner || !host) throw Error('Missing identity configuration');
const file = join(directory,'library.json');
function load() {
  const {revision,notes}: Snapshot = JSON.parse(readFileSync(file,'utf8'));
  const index = notes.map(({id,title,path,raw}) => ({
    item:{id,title,path}, key:(title+'\n'+path).toLowerCase(), text:raw.toLowerCase()
  })).sort((a,b) => Number(b.item.path==='home.md') - Number(a.item.path==='home.md') ||
    a.item.title.localeCompare(b.item.title));
  return {revision,index,byId:new Map(notes.map(n => [n.id,n]))};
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
    if (path !== '/list' && !/^\/(note|download)\/[a-f0-9]{64}$/.test(path)) return reply(404);
    const stat = statSync(file);
    const next = stat.ino + ':' + stat.mtimeMs;
    if (!current || stamp!==next) {
      current=load();
      stamp=next;
    }
    const {revision,index,byId}=current;
    if (path==='/list') {
      const q=(url.searchParams.get('q')||'').trim().toLowerCase();
      const folder=url.searchParams.get('folder')||'';
      const offset=Number(url.searchParams.get('offset')||0);
      if (!Number.isSafeInteger(offset)||offset<0||q.length>200) return reply(400);
      const scoped = index.filter(n=>!folder || n.item.path.startsWith(folder+'/'));
      const matches = q ? scoped.filter(n=>n.key.includes(q)).concat(
        scoped.filter(n=>!n.key.includes(q) && n.text.includes(q))) : scoped;
      const items = matches.slice(offset,offset+25).map(n=>n.item);
      const folders = [...new Set(index.flatMap(n=>n.item.path.includes('/')?[n.item.path.split('/')[0]]:[]))].sort();
      return reply(200,JSON.stringify({revision,folders,items,total:matches.length}),'application/json');
    }
    const match = /^\/(note|download)\/([a-f0-9]{64})$/.exec(path);
    const note=match && byId.get(match[2]);
    if (!note) return reply(404,'Note unavailable');
    if (match[1]==='download') {
      res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(note.path.split('/').pop()!).replace(/'/g,'%27'));
      return reply(200,note.raw,'text/markdown');
    }
    return reply(200,JSON.stringify({note,revision,paths:index.map(({item})=>[item.path,item.id])}),'application/json');
  } catch { reply(503,'Library unavailable'); }
});
rmSync(socket,{force:true});
server.listen(socket);
