import {Fragment, useEffect, useState, type ReactNode} from 'react';
import {fromMarkdown} from 'mdast-util-from-markdown';
import type {RootContent} from 'mdast';
import {Workspace} from '../Workspace';

import {NoteRow, type Item} from './NoteRow';
type Listing = {items:Item[]; total:number; revision:string; folders:string[]};
type Reading = {note:Item & {raw:string}; revision:string; paths:[string,string][]};

// Render a bounded set of elements. Never load embedded files, remote images or raw HTML.
function Markdown({note,paths}:Reading) {
  const exact=new Map(paths);
  const names=new Map<string,string|null>();
  for (const [path,id] of paths) {
    const name=path.split('/').pop()!;
    names.set(name,names.has(name)?null:id);
  }
  function link(target:string, label:ReactNode, wiki=false) {
    if (/^https?:\/\//i.test(target)) return <a href={target} rel="noreferrer noopener" target="_blank">{label}</a>;
    let path=target.split('#')[0].trim();
    if (!path) return label;
    try { path=decodeURIComponent(path); } catch { return label; }
    if (!path.endsWith('.md')) path+='.md';
    const parts=note.path.split('/').slice(0,-1);
    for(const part of path.split('/')) {
      if(part==='..') parts.pop();
      else if(part && part!=='.') parts.push(part);
    }
    const relative=exact.get(parts.join('/'));
    const id=(wiki?exact.get(path):relative) ?? (wiki?relative:exact.get(path)) ?? names.get(path);
    return id?<a href={'#'+id}>{label}</a>:label;
  }
  function render(node:RootContent):ReactNode {
    const children='children' in node?node.children.map((c,i)=><Fragment key={i}>{render(c)}</Fragment>):null;
    switch(node.type) {
      case 'text': return node.value.split(/(\[\[[^\]\n]+\]\])/g).map((text,i)=>{
        if(i%2===0) return text;
        const [target,label]=text.slice(2,-2).split('|');
        return <Fragment key={i}>{link(target,label||target,true)}</Fragment>;
      });
      case 'paragraph': return <p>{children}</p>;
      case 'heading': return node.depth<=2?<h2>{children}</h2>:<h3>{children}</h3>;
      case 'strong': return <strong>{children}</strong>;
      case 'emphasis': return <em>{children}</em>;
      case 'blockquote': return <blockquote>{children}</blockquote>;
      case 'list': return node.ordered?<ol>{children}</ol>:<ul>{children}</ul>;
      case 'listItem': return <li>{children}</li>;
      case 'inlineCode': return <code>{node.value}</code>;
      case 'code': return <pre>{node.value}</pre>;
      case 'link': return link(node.url,children);
      case 'image': return node.alt;
      case 'thematicBreak': return <hr/>;
      case 'break': return <br/>;
      case 'html': return node.value;
      default: return children;
    }
  }
  const body=note.raw.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\s*(?:\n|$)/,'');
  return <article>{fromMarkdown(body).children.map((node,i)=>
    i===0 && node.type==='heading' && node.depth===1 && body.startsWith('# '+note.title+'\n') ?
      null : <Fragment key={i}>{render(node)}</Fragment>)}</article>;
}



export function Library() {
  const [id,setId]=useState(location.hash.slice(1));
  const [query,setQuery]=useState('');
  const [folder,setFolder]=useState('');
  const [offset,setOffset]=useState(0);
  const [result,setResult]=useState<{url:string;data?:Reading|Listing}>();
  const url=id?'/knowledge/note/'+(/^[a-f0-9]{64}$/.test(id)?id:'missing'):'/knowledge/list?'+new URLSearchParams({q:query,folder,offset:String(offset)});
  useEffect(()=>{
    const change=()=>{setId(location.hash.slice(1));window.scrollTo(0,0)};
    window.addEventListener('hashchange',change);
    return ()=>window.removeEventListener('hashchange',change);
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const response=await fetch(url,{signal:controller.signal,cache:'no-store'});
        if(!response.ok) throw Error();
        const data=await response.json();
        if(!controller.signal.aborted) setResult({url,data});
      } catch { if (!controller.signal.aborted) setResult({url}); }
    },id?0:150);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[url,id]);
  const data=result?.url===url?result.data:undefined;
  const list=data && 'items' in data?data:undefined;
  const read=data && 'note' in data?data:undefined;
  function page(next:number) {setOffset(next); window.scrollTo(0,0)}
  return <Workspace active="knowledge" label="Private · Read only">
    <div className="library">
      <header className="page-bar">
        <div>{id && <a className="library-back" href="#">← Knowledge Base</a>}
          <h1>{read?.note.title || 'Knowledge Base'}</h1>
          <p className="subtitle">{read?.note.path || 'Second Brain'}{data && ' · '+data.revision.slice(0,8)}</p>
        </div>
        {read && <a className="library-action" href={'/knowledge/download/'+read.note.id} download>Download Markdown</a>}
      </header>
      {!id && <div className="library-filter">
        <input type="search" aria-label="Search notes" placeholder="Search titles, paths and text" maxLength={200}
          value={query} onChange={e=>{setQuery(e.target.value);setOffset(0)}}/>
        <select aria-label="Folder" value={folder} onChange={e=>{setFolder(e.target.value);setOffset(0)}}>
          <option value="">All folders</option>
          {(list?.folders || (folder?[folder]:[])).map(f=><option key={f}>{f}</option>)}
        </select>
      </div>}
      {result?.url!==url?<p role="status">Loading…</p>:!data?<p role="alert">Couldn’t open this view. <a href="/knowledge">Reload the library</a></p>:null}
      {list && <section className="group">
        <div className="heading"><h2 role="status">{list.total? (offset+1)+'–'+(offset+list.items.length)+' of '+list.total+' notes':'No matches. Try a different phrase or folder.'}</h2></div>
        {list.items.map(item=><NoteRow key={item.id} item={item}/>)}
        <div className="library-paging">
          {offset>0 && <button onClick={()=>page(offset-25)}>Previous</button>}
          {offset+25<list.total && <button onClick={()=>page(offset+25)}>Next</button>}
        </div>
      </section>}
      {read && <Markdown {...read}/>}
    </div>
  </Workspace>;
}
