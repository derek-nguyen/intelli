import { Inbox, Star, TextSearch, Files } from 'lucide-react';
import type { Finding } from './filing.ts';

interface NavigationProps {
  view: string;
  inboxCount: number;
  savedCount: number;
  sources: boolean;
  scan: string;
  scans: [string, string][];
  onView(view: string): void;
  onSources(): void;
  onScan(scan: string): void;
}

export function FilingNavigation(props: NavigationProps) {
  const { view, onView } = props;
  return <>
    <div className="brand"><span className="workspace-icon">F</span>Filing desk</div>
    <div className="nav-group">
      <button data-view="review" type="button" aria-pressed={view === 'review'} onClick={() => onView('review')}>
        <span className="nav-icon" aria-hidden="true"><Inbox size={15}/></span>Inbox <small id="fi-inbox-count">{props.inboxCount}</small>
      </button>
      <button data-view="saved" type="button" aria-pressed={view === 'saved' || view === 'compare'} onClick={() => onView('saved')}>
        <span className="nav-icon" aria-hidden="true"><Star size={15}/></span>Shortlist <small id="fi-count">{props.savedCount}</small>
      </button>
    </div>
    <div className="nav-group">
      <div className="nav-head">Workspace</div>
      <button data-view="intake" type="button" aria-pressed={view === 'intake'} onClick={() => onView('intake')}>
        <span className="nav-icon" aria-hidden="true"><TextSearch size={15}/></span>Scan a filing
      </button>
      <button id="fi-source-toggle" type="button" aria-expanded={props.sources} aria-controls="fi-sources" onClick={props.onSources}>
        <span className="nav-icon" aria-hidden="true"><Files size={15}/></span>Source filings
      </button>
    </div>
    <label className="scan-select">Inbox scan
      <select id="fi-scan" aria-label="Filter inbox by scan" value={props.scan} onChange={event => props.onScan(event.target.value)}>
        {props.scans.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  </>;
}

type Row = Pick<Finding, 'id' | 'name' | 'meta' | 'tag' | 'tone'> & { initials: string; code: string };
interface QueueProps {
  rows: Row[];
  selectedId: string;
  view: string;
  savedCount: number;
  onPick(id: string): void;
  onCompare(): void;
}

export function FindingQueue({ rows, selectedId, view, savedCount, onPick, onCompare }: QueueProps) {
  const shortlist = view === 'saved' || view === 'compare';
  const reading = view === 'review' || view === 'saved';
  return <>
    <header className="topline">
      <h2 id="fi-queue-title">{shortlist ? 'Shortlist' : 'Inbox'}</h2>
      <span className="quiet" id="fi-queue-count">{rows.length}</span>
    </header>
    <div id="fi-list">
      {rows.map(row => <button key={row.id} type="button" className="pick" data-id={row.id}
        aria-pressed={reading && row.id === selectedId} onClick={() => onPick(row.id)}>
        <span className="avatar" aria-hidden="true">{row.initials}</span>
        <span><strong>{row.name}</strong><span className="summary">{row.code} · {row.meta.split(' · ')[0]}</span></span>
        <span className={'dot ' + (row.tone || 'resolved')} aria-label={row.tag}/>
      </button>)}
    </div>
    <label className="mobile-picker" hidden={!rows.length}>Finding
      <select id="fi-picker" value={selectedId} onChange={event => onPick(event.target.value)}>
        {rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
    </label>
    <button id="fi-compare" type="button" hidden={!shortlist || savedCount < 2} onClick={onCompare}>Compare shortlist</button>
  </>;
}
