import {AttachmentRow} from './Attachments';
import { useState } from 'react';
import { Collections } from './Collections';
import { NoteTable } from './NoteTable';
import { NoteRow } from './NoteRow';
import { Sections } from '../Workspace';

export const example = {
  title:'Research journal', type:'Article', source:'Field notes', topics:['Product'],
  updated:'2026-10-01', path:'wiki/research/journal.md', id:'library-demo', noteId:'library-demo', key:'journal',
  excerpt:'Compare the research notes from three customer interviews.',
};

export function LibraryExample({prefix}: {prefix?:string}) {
  const [favorite,setFavorite] = useState(false);
  const [expanded,setExpanded] = useState(true);
  const [folder,setFolder] = useState('wiki/research');
  return <div className="library-example">
    <Sections active="knowledge" prefix={prefix}/>
    <div className="library-nav">
      <Collections collections={[{path:'wiki',count:1},{path:'wiki/research',count:1}]}
        selected={folder} open={expanded?['wiki']:[]} toggle={()=>setExpanded(!expanded)} choose={setFolder}/>
    </div>
    <NoteRow item={example} query="research" favorite={favorite} toggle={()=>setFavorite(!favorite)}/>
    <section className="note-files"><h3>Attachments</h3><ul><AttachmentRow file={{id:"demo",name:"Interview notes.pdf",mime:"application/pdf",size:482000,sha256:"84bcf2b1",created:"2026-10-01T12:00:00Z"}}/></ul></section>
    <NoteTable headers={['Interview','Main concern','Next step']} rows={[
      ['First visit','Finding a note','Check search results'],
      ['Returning user','Resuming work','Try recent notes'],
    ]}/>
  </div>;
}
