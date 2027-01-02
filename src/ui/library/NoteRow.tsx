import { BookOpen, FileText, Newspaper, Star, Wrench } from 'lucide-react';
import type { LibraryItem } from '../../../server/library.ts';

export function Highlight({text,query}: {text:string; query:string}) {
  const words = query.trim().split(/\s+/).filter(Boolean).sort((a,b) => b.length-a.length);
  if (!words.length) return text;
  const pattern = words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return text.split(new RegExp('('+pattern+')','gi')).map((part,i) => i%2 ? <mark key={i}>{part}</mark> : part);
}

export function NoteIcon({type}: {type:string}) {
  const [Icon,tone] = /book/i.test(type) ? [BookOpen,'book'] :
    /tool/i.test(type) ? [Wrench,'tool'] : /article/i.test(type) ? [Newspaper,'article'] : [FileText,'note'];
  return <span className={'note-icon '+tone}><Icon size={19} aria-hidden="true"/></span>;
}

export function FavoriteButton({title, favorite, toggle}: {title:string; favorite:boolean; toggle:()=>void}) {
  return <button className="favorite" aria-label={'Favorite '+title} aria-pressed={favorite} onClick={toggle}>
    <Star size={18} fill={favorite?'currentColor':'none'} aria-hidden="true"/>
  </button>;
}

type RowProps = {
  item:LibraryItem;
  query?:string;
  selected?:boolean;
  showPath?:boolean;
  favorite?:boolean;
  toggle?:()=>void;
};

function sourceLabel(source:string) {
  if (!/^https?:\/\//i.test(source)) return source;
  try { return new URL(source).hostname; } catch { return 'Web source'; }
}

export function NoteRow({item, query='', selected, showPath=false, favorite=false, toggle}: RowProps) {
  const date = item.updated?.slice(0,10);
  return <div className="note-entry">
    <a className="library-row" href={'#'+(item.noteId ?? item.id)} aria-current={selected?'true':undefined} title={item.path}>
      <NoteIcon type={item.type}/>
      <span className="note-content">
        <b><Highlight text={item.title} query={query}/></b>
        {item.excerpt && <span className="excerpt"><Highlight text={item.excerpt} query={query}/></span>}
        <small>
          <strong><Highlight text={item.type} query={query}/></strong>
          {item.source && <> · <Highlight text={sourceLabel(item.source)} query={query}/></>}
          {item.topics.slice(0,2).map(t=><span key={t}> · <Highlight text={t} query={query}/></span>)}
          {date && <> · <time dateTime={date}>Updated {date}</time></>}
        </small>
        {(showPath || (query.trim() && item.path.toLowerCase().includes(query.trim().toLowerCase()))) &&
          <span className="note-path"><Highlight text={item.path} query={query}/></span>}
      </span>
    </a>
    {toggle && <FavoriteButton title={item.title} favorite={favorite} toggle={toggle}/>}
  </div>;
}
