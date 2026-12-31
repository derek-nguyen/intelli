export type Item = {path:string;title:string;id:string};

export function NoteRow({item}: {item:Item}) {
  return <a className="library-row" href={'#'+item.id}>
    <span><b>{item.title}</b><small>{item.path}</small></span>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m9 6 6 6-6 6"/></svg>
  </a>;
}
