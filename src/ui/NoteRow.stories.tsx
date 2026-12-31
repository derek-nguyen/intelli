import type {Meta, StoryObj} from '@storybook/react-vite';
import {NoteRow} from './NoteRow';
import '../library.css';

export default {title:'Knowledge Base/Note row', component:NoteRow} satisfies Meta<typeof NoteRow>;
export const SearchResult:StoryObj<typeof NoteRow> = {
  args:{item:{title:'Research journal',path:'wiki/research/journal.md',id:'journal'}}
};
