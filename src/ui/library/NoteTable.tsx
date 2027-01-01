import type {ReactNode} from 'react';
import type {Table} from 'mdast';

type Props = {
  headers: ReactNode[];
  rows: ReactNode[][];
  align?: Table['align'];
};

export function NoteTable({headers,rows,align}:Props) {
  return <div className="note-table" role="region" aria-label="Note table" tabIndex={0}>
    <table>
      <thead><tr>{headers.map((header,i)=>
        <th key={i} scope="col" data-align={align?.[i]}>{header}</th>
      )}</tr></thead>
      <tbody>{rows.map((row,r)=>
        // Markdown uses the header width, even for rows with missing or extra cells.
        <tr key={r}>{headers.map((_,i)=>
          <td key={i} data-align={align?.[i]}>{row[i]}</td>
        )}</tr>
      )}</tbody>
    </table>
  </div>;
}
