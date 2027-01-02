import {Fragment, type ReactNode} from 'react';
import {fromMarkdown} from 'mdast-util-from-markdown';
import {gfmTable} from 'micromark-extension-gfm-table';
import {gfmTableFromMarkdown} from 'mdast-util-gfm-table';
import type {RootContent} from 'mdast';
import {NoteTable} from './NoteTable';

const markdownOptions={extensions:[gfmTable()],mdastExtensions:[gfmTableFromMarkdown()]};

export type Reading = {
  note: {id:string; noteId?:string; key:string; title:string; path:string; raw:string};
  revision:string;
  paths:[string,string][];
};

// Render a bounded set of elements. Never load embedded files, remote images or raw HTML.
export function Markdown({note,paths}:Reading) {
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
    if (node.type==='table') {
      const [header,...rows]=node.children;
      return <NoteTable headers={header.children.map(render)}
        rows={rows.map(row=>row.children.map(render))} align={node.align}/>;
    }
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
  return <article>{fromMarkdown(body,markdownOptions).children.map((node,i)=>
    i===0 && node.type==='heading' && node.depth===1 && body.startsWith('# '+note.title+'\n') ?
      null : <Fragment key={i}>{render(node)}</Fragment>)}</article>;
}
