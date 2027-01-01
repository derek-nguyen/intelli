import { ChevronRight, Folder, FolderOpen } from 'lucide-react';
import type { LibraryList } from '../../../server/library.ts';

export function Collections({collections, selected, open, toggle, choose}: {
  collections: LibraryList['collections']; selected:string; open:string[];
  toggle:(path:string)=>void; choose:(path:string)=>void;
}) {
  const children = new Map<string,typeof collections>();
  for (const item of collections) {
    const parent = item.path.substring(0,item.path.lastIndexOf('/'));
    if (!children.has(parent)) children.set(parent,[]);
    children.get(parent)!.push(item);
  }
  function branch(parent:string) {
    return <ul>{children.get(parent)?.map(({path,count})=>{
      const expanded = open.includes(path);
      const Icon = expanded ? FolderOpen : Folder;
      const title = path.split('/').at(-1)!;
      return <li key={path}>
        <div className="folder-line">
          {children.has(path) && <button aria-label={'Toggle '+title} aria-expanded={expanded} onClick={()=>toggle(path)}>
            <ChevronRight aria-hidden="true"/>
          </button>}
          <button className="folder" aria-current={selected===path?'location':undefined} onClick={()=>choose(path)}>
            <Icon aria-hidden="true"/><span>{title}</span><small>{count}</small>
          </button>
        </div>
        {expanded && children.has(path) && branch(path)}
      </li>;
    })}</ul>;
  }
  return <div className="collections">{branch('')}</div>;
}
