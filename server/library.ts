import { createServer, request } from 'node:http';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export type { LibraryItem, LibraryList } from './library-api.ts';

const [socket, apiSocket, assets, ownerFile, host] = process.argv.slice(2);
const owner = readFileSync(ownerFile,'utf8').trim();
if (!owner || !host) throw Error('Missing identity configuration');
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
    // Authenticate first. Never forward caller headers, arbitrary URLs or methods.
    const upstream=request({socketPath:apiSocket,path:path+url.search,method:'GET',agent:false},response=>{
      const status=response.statusCode;
      if (!status || ![200,400,404].includes(status)) {
        response.resume();
        return reply(503,'Library unavailable');
      }
      for (const name of ['content-type','content-disposition']) {
        const value=response.headers[name];
        if (value) res.setHeader(name,value);
      }
      res.statusCode=status;
      response.on('error',()=>res.destroy());
      response.pipe(res);
    });
    upstream.setTimeout(15000,()=>upstream.destroy());
    upstream.on('error',()=>{
      if (!res.headersSent) reply(503,'Library unavailable');
      else res.destroy();
    });
    res.once('close',()=>upstream.destroy());
    upstream.end();
  } catch { reply(503,'Library unavailable'); }
});
rmSync(socket,{force:true});
server.listen(socket);
