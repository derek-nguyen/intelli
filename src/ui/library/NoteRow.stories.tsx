import type {Meta, StoryObj} from '@storybook/react-vite';
import {NoteRow} from './NoteRow';
import './library.css';
import { example, LibraryExample } from './LibraryExample';

export default {title:'Knowledge Base/Note row', component:NoteRow} satisfies Meta<typeof NoteRow>;
export const SearchResult:StoryObj<typeof NoteRow> = {
  args:{item:example,query:'research'}
};

export const Selected:StoryObj<typeof NoteRow> = {args:{item:example,selected:true,favorite:true,toggle:()=>{}}};
export const Browse = {render:()=> <LibraryExample/>};
