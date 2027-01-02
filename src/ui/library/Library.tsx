import {Attachments} from './Attachments';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Clock, FolderTree, History, LayoutGrid, LibraryBig, Maximize2, Minimize2, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import type { LibraryList } from '../../../server/library.ts';
import { Workspace } from '../Workspace';
import { Collections } from './Collections';
import { Markdown, type Reading } from './Markdown';
import { FavoriteButton, NoteIcon, NoteRow } from './NoteRow';
import { defaults, labels, preferences, remember, resume, saveFavorites, validId, type View } from './libraryState';

// Never display the preceding URL's data while its replacement is in flight.
function useRead<T>(url:string, deny:()=>void, delay=0) {
  const [result,setResult] = useState<{url:string; data?:T}>();
  useEffect(()=>{
    if (!url) { setResult(undefined); return; }
    const controller = new AbortController();
    const timer = setTimeout(async()=>{
      try {
        const response = await fetch(url,{signal:controller.signal,cache:'no-store'});
        if (response.status===401 || response.status===403) {
          deny();
          if(document.body.dataset.hosted && response.status===401) location.reload();
          return;
        }
        if (!response.ok) throw Error();
        const data:T = await response.json();
        if (!controller.signal.aborted) setResult({url,data});
      } catch {
        if (!controller.signal.aborted) setResult({url});
      }
    },delay);
    return ()=>{clearTimeout(timer); controller.abort();};
  },[url,deny,delay]);
  return result?.url===url ? result : undefined;
}

const views = [
  ['overview',LayoutGrid], ['all',LibraryBig], ['favorites',Star], ['recent',History], ['updated',Clock],
] as const;
const hashId = () => validId(location.hash.slice(1)) ? location.hash.slice(1) : '';
const listUrl = (params:URLSearchParams) => '/knowledge/list?'+params;

export function Library() {
  const [denied,setDenied] = useState(false);
  const deny = useCallback(()=>{
    remember(null);
    setDenied(true);
  },[]);
  return denied ? <main className="library-denied"><h1>Private workspace</h1>
    <p role="alert">Access denied. <a href="/knowledge">Check access again</a></p></main> :
    <Reader deny={deny}/>;
}

function Reader({deny}: {deny:()=>void}) {
  const [saved] = useState(resume);
  const [criteria,setCriteria] = useState<typeof defaults>(()=>({
    view:saved.view, folder:saved.folder, offset:saved.offset, q:saved.q,
    type:saved.type, topic:saved.topic, since:saved.since, sort:saved.sort,
  }));
  const {q,view,folder,offset,topic,type,since,sort} = criteria;
  const [open,setOpen] = useState(saved.open);
  const [stars,setStars] = useState(preferences);
  const [recent,setRecent] = useState(saved.recent);
  // Do not reorder the list under the reader when a note opens.
  const [viewed,setViewed] = useState(saved.selected ? saved.viewed : saved.recent);
  const [selected,setSelected] = useState(()=>hashId() || (!location.hash && validId(saved.selected) ? saved.selected : ''));
  const [wide,setWide] = useState(false);
  const [filters,setFilters] = useState(!!(topic||type||since));
  const [browse,setBrowse] = useState(false);
  const [notice,setNotice] = useState('');
  const listBox = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const origin = useRef(saved.origin);
  const restoreY = useRef(saved.y);
  const previewY = useRef(saved.previewY);
  const previous = useRef(selected);
  const filterCount = [topic,type,since].filter(Boolean).length;
  const searching = !!q.trim();
  const scope = folder || (view==='recent' || view==='favorites' ? labels[view] : labels.all);
  const projectContext = folder.split('/')[0].toLowerCase()==='projects' || /^projects?$/i.test(type);
  const overview = view==='overview' && !searching && !filterCount;
  const byVisit = view==='recent' || (overview && viewed.length>0);
  const ordered = view==='favorites' || byVisit;
  const alphabetical = view==='all' && !searching;
  const params = new URLSearchParams({q,folder,topic,type,since,offset:String(offset),
    sort:sort || (searching || ordered ? '' : alphabetical ? 'title' : 'updated')});
  if (ordered) params.set('keys',(view==='favorites'?stars:viewed).join(','));
  const result = useRead<LibraryList>(listUrl(params),deny,140);
  const list = result?.data;
  const savedList = useRead<LibraryList>(overview && stars.length ?
    listUrl(new URLSearchParams({keys:stars.join(',')})) : '',deny);
  const favorites = savedList?.data;
  const reading = useRead<Reading>(selected ? '/knowledge/note/'+selected : '',deny);
  const note = reading?.data?.note;
  const fileNote = document.body.dataset.hosted && note?.noteId;
  const filePanel = useRef<HTMLElement>(null);

  // Keep view history out of note bodies, the URL and durable browser storage.
  useEffect(()=>{
    function leave() {
      remember({...criteria, open, recent, viewed, selected, origin:origin.current,
        y:selected ? restoreY.current : listBox.current?.scrollTop ?? 0,previewY:preview.current?.scrollTop ?? 0});
    }
    // A restored browser snapshot must pass the owner check again.
    function resumePage(event:PageTransitionEvent) { if (event.persisted) location.reload(); }
    window.addEventListener('pageshow',resumePage);
    window.addEventListener('pagehide',leave);
    return ()=>{
      window.removeEventListener('pagehide',leave);
      window.removeEventListener('pageshow',resumePage);
    };
  },[criteria,open,recent,viewed,selected]);
  useEffect(()=>{
    if (!location.hash && validId(saved.selected)) history.replaceState(null,'','#'+saved.selected);
    function change() {
      setSelected(hashId());
      setWide(false);
    }
    function keyboard(event:KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='k') {
        event.preventDefault();
        close();
        requestAnimationFrame(()=>{input.current?.focus(); input.current?.select();});
      } else if (event.key==='Escape') {
        if (location.hash && hashId()) close();
        else setBrowse(false);
      }
    }
    window.addEventListener('hashchange',change);
    window.addEventListener('keydown',keyboard);
    return ()=>{
      window.removeEventListener('hashchange',change);
      window.removeEventListener('keydown',keyboard);
    };
  },[saved]);
  useLayoutEffect(()=>{
    if (selected) previous.current = selected;
    if (!list || !listBox.current) return;
    listBox.current.scrollTop = restoreY.current;
    if (!selected) restoreY.current = 0;
    if (!selected && previous.current) {
      const links = listBox.current.querySelectorAll<HTMLAnchorElement>('a[href^="#"]');
      const target = Array.from(links).find(a=>a.hash==='#'+origin.current);
      (target ?? input.current)?.focus({preventScroll:true});
    }
    previous.current = selected;
  },[list,selected]);
  useLayoutEffect(()=>{
    if (!selected) return;
    preview.current?.focus({preventScroll:true});
    if (note) {
      preview.current!.scrollTop = previewY.current;
      previewY.current = 0;
      setRecent(old=>[note.key,...old.filter(k=>k!==note.key)].slice(0,25));
    }
  },[selected,note]);

  function close() {
    history.replaceState(null,'',location.pathname);
    setSelected('');
    setWide(false);
  }
  function update(next:Partial<typeof defaults>) {
    restoreY.current=0;
    if (selected) close();
    setCriteria(old=>({...old,offset:0,...next}));
    setBrowse(false);
  }
  function navigate(view:View, folder='', reset=false) {
    setViewed(recent);
    update({...defaults,view,folder,q:view==='all' && !reset ? q : ''});
    setFilters(false);
  }
  function toggle(key:string) {
    const next = stars.includes(key) ? stars.filter(k=>k!==key) : [key,...stars];
    if (next.length>200) { setNotice('Remove a favorite before adding another. This browser holds 200 favorites.'); return; }
    setNotice(saveFavorites(next) ? '' : 'Browser storage is unavailable. Favorites will last until you leave.');
    setStars(next);
    if (view==='favorites' && list?.items.length===1 && offset) update({offset:offset-25});
  }

  const navigation = <div className="library-nav">
    <button className="browse" aria-expanded={browse} onClick={()=>setBrowse(!browse)}>
      <FolderTree aria-hidden="true"/>{folder || 'Browse collection'}</button>
    <div className={browse?'nav-links expanded':'nav-links'}>
      {views.map(([name,Icon])=><button key={name} onClick={()=>navigate(name)}
        aria-current={!folder && view===name?'location':undefined}>
        <Icon aria-hidden="true"/>{labels[name]}{name==='all' && <small>{list?.size}</small>}
      </button>)}
      <h2>Collections</h2>
      {list && <Collections collections={list.collections} selected={folder} open={open}
        toggle={path=>setOpen(old=>old.includes(path)?old.filter(p=>p!==path):[...old,path])}
        choose={path=>navigate('all',path)}/>}
    </div>
  </div>;

  return <Workspace active="knowledge" label={document.body.dataset.hosted?'Private · Owner':'Private · Read only'} navigation={navigation}>
    <div className={'library'+(selected?' previewing':'')+(wide?' full':'')}>
      <div className="library-list">
        <header className="library-heading">
          <h1>Knowledge Base</h1>
          <span>{list && 'Personal · '+list.revision.slice(0,8)}</span>
        </header>
        <div className="search-scope">
          <label htmlFor="note-search">Search in {scope}</label>
          {(folder || view==='recent' || view==='favorites') && <button onClick={()=>{
            navigate('all');
            input.current?.focus();
          }}>Search all notes</button>}
        </div>
        <div className="library-filter">
          <label className="library-search"><Search size={19} aria-hidden="true"/>
            <input id="note-search" type="search" ref={input} placeholder="Search notes"
              maxLength={200} value={q} onChange={e=>update({q:e.target.value,sort:''})}/>
            <kbd>{navigator.platform.startsWith('Mac')?'⌘ K':'Ctrl K'}</kbd>
          </label>
          <button aria-expanded={filters} onClick={()=>setFilters(!filters)} aria-label="Filters">
            <SlidersHorizontal aria-hidden="true" size={17}/><span>Filters</span>{filterCount || ''}
          </button>
        </div>
        {filters && <div className="library-options">
          <label>Type<select value={type} onChange={e=>update({type:e.target.value})}>
            <option value="">All types</option>
            {(list?.types ?? [type]).filter(Boolean).map(t=><option key={t}>{t}</option>)}
          </select></label>
          <label>Topic<select value={topic} onChange={e=>update({topic:e.target.value})}>
            <option value="">All topics</option>
            {(list?.topics ?? [topic]).filter(Boolean).map(t=><option key={t}>{t}</option>)}
          </select></label>
          <label>Updated since<input type="date" value={since} onChange={e=>update({since:e.target.value})}/></label>
          <button onClick={()=>update({type:'',topic:'',since:''})}>Clear filters</button>
        </div>}
        {notice && <p role="status">{notice}</p>}
        <div className="library-results" ref={listBox} onClick={event=>{
          const link = (event.target as Element).closest('a');
          if (link?.hash) { origin.current=link.hash.slice(1); restoreY.current=listBox.current!.scrollTop; }
        }}>
          {(filters || projectContext) && <p className="project-help">
            Collections are folders. Type uses a note’s metadata or, if missing, its folder name.
            {' '}A project note is separate from a project in{' '}
            {document.body.dataset.hosted ? <a href="/workspace#projects">Workspace</a> : 'Workspace'}.
          </p>}
          {folder && <div className="library-trail"><button onClick={()=>navigate('all')}>All notes</button>
            {folder.split('/').map((name,i,parts)=><span key={i}> / <button onClick={()=>navigate('all',parts.slice(0,i+1).join('/'))}>{name}</button></span>)}
          </div>}
          {!result ? <p role="status">Loading notes…</p> : !list ?
            <p role="alert">Couldn’t load the library. <a href="/knowledge">Retry</a></p> : <>
            {overview && <>
              <div className="library-bar"><h2><Star/>Favorites</h2>
                <button onClick={()=>navigate('favorites')}>View all <ArrowRight size={16}/></button>
              </div>
              {favorites?.items.length ? <div className="favorite-notes">
                {favorites.items.slice(0,3).map(n=><a href={'#'+(n.noteId ?? n.id)} key={n.id}>
                  <NoteIcon type={n.type}/><b>{n.title}</b><small>{n.type}</small>
                </a>)}
              </div> : <p className="star-hint">{!stars.length ? 'Star a note to keep it here.' :
                !savedList ? 'Loading favorites…' : !favorites ? 'Couldn’t load favorites.' : 'Saved notes are no longer available.'}</p>}
            </>}
            <div className="library-bar">
              <h2>{searching?'Search results':folder?folder.split('/').at(-1):overview?(byVisit?'Recently viewed':'Recently updated'):view==='overview'?'Filtered notes':labels[view]}</h2>
              <select aria-label="Sort notes" value={sort} onChange={e=>update({sort:e.target.value})}>
                <option value="">{searching?'Relevance':ordered?(byVisit?'Last viewed':'Last starred'):alphabetical?'Title A–Z':'Last updated'}</option>
                {(searching||ordered||alphabetical) && <option value="updated">Last updated</option>}
                {!alphabetical && <option value="title">Title A–Z</option>}
              </select>
            </div>
            {list.items.length ? <>
              <p className="library-total" role="status">{list.total===1?'1 note':(offset+1)+'–'+(offset+list.items.length)+' of '+list.total+' notes'}</p>
              <div className="group">{list.items.map(item=>
                <NoteRow key={item.id} item={item} query={q} selected={selected===item.id || selected===item.noteId}
                  showPath={list.items.some(n=>n.id!==item.id && n.title===item.title)}
                  favorite={stars.includes(item.key)} toggle={()=>toggle(item.key)}/>)}</div>
              <div className="library-paging">
                {offset>0 && <button onClick={()=>update({offset:offset-25})}>Previous</button>}
                {offset+25<list.total && <button onClick={()=>update({offset:offset+25})}>Next</button>}
              </div>
            </> : <div className="library-empty">
              <p role="status">{!searching && !filterCount && view==='recent'?'Open a note to see it here.':
                !searching && !filterCount && view==='favorites'?'Star a note to keep it here.':'No matches. Try a different phrase or collection.'}</p>
              <button onClick={()=>navigate('all','',true)}>{searching || filterCount ? 'Clear search and filters' : 'Show all notes'}</button>
            </div>}
          </>}
        </div>
      </div>
      {selected && <aside className="note-preview" aria-label="Note preview" ref={preview} tabIndex={-1}>
        <div className="preview-actions">
          <button onClick={close} aria-label="Close preview"><X aria-hidden="true" size={18}/>Close</button>
          {note && <FavoriteButton title={note.title} favorite={stars.includes(note.key)} toggle={()=>toggle(note.key)}/>}
          <button className="expand" onClick={()=>setWide(!wide)} aria-label={wide?'Shrink preview':'Expand preview'}>
            {wide?<Minimize2 size={18}/>:<Maximize2 size={18}/>}
          </button>
        </div>
        {!reading ? <p role="status">Opening note…</p> : !reading.data ?
          <p role="alert">This note is unavailable. Close the preview and search again.</p> : <>
          <h2>{reading.data.note.title}</h2>
          <p className="subtitle">{reading.data.note.path} · {reading.data.revision.slice(0,8)}</p>
          <div className="note-tools">
            <a className="library-action" href={'/knowledge/download/'+reading.data.note.id} download>Download Markdown</a>
            {fileNote && <button type="button" onClick={()=>{
              filePanel.current?.scrollIntoView({block:'start'});
              filePanel.current?.focus({preventScroll:true});
            }}>Attachments</button>}
          </div>
          <Markdown {...reading.data}/>
          {fileNote && <Attachments key={fileNote} panel={filePanel} noteId={fileNote} deny={deny}/>}
        </>}
      </aside>}
    </div>
  </Workspace>;
}
