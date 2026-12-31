import { useState } from 'react';
import { FilingNavigation, FindingQueue } from './FilingNavigation';

const rows = [
  { id: 'cost', name: 'Higher freight costs', code: '01', initials: 'NS', meta: 'Operations', tone: 'resolved', tag: 'Reviewed' },
  { id: 'price', name: 'Pricing changes', code: '02', initials: 'NS', meta: 'Sales', tone: '', tag: 'Open' },
];

export function FilingExample() {
  const [view, setView] = useState('review');
  const [scan, setScan] = useState('all');
  const [sources, setSources] = useState(false);
  const [id, setId] = useState(rows[0].id);
  const visible = view === 'saved' || scan === 'operations' ? rows.slice(0, 1) : rows;
  const selected = visible.find(row => row.id === id) ?? visible[0];
  return <div id="filing-inbox" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
    <nav className="workspace" aria-label="Example workspace">
      <FilingNavigation view={view} inboxCount={rows.length} savedCount={1} sources={sources} scan={scan}
        scans={[['all', 'All scans'], ['operations', 'Operations']]}
        onView={setView} onSources={() => setSources(!sources)} onScan={value => { setScan(value); setView('review'); }}/>
    </nav>
    <div id="fi-sources" hidden={!sources}>North Shore · Annual report</div>
    {view === 'intake' ? <p>Scan a filing</p> :
      <aside className="queue" aria-label="Example findings">
        <FindingQueue rows={visible} selectedId={selected.id} view={view} savedCount={1} onPick={setId} onCompare={() => setView('compare')}/>
      </aside>}
  </div>;
}
