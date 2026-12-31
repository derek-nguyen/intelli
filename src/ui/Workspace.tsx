import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type Page = 'knowledge' | 'today' | 'review' | 'filing-desk';

const links = {
  today: { label: 'Home', detail: '', icon: <path strokeLinejoin="round" d="M3 10 12 3l9 7v11h-6v-7H9v7H3z"/> },
  knowledge: { label: 'Knowledge Base', detail: 'Private · Second Brain',
    icon: <path strokeLinejoin="round" d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15"/> },
  'filing-desk': { label: 'SEC Filing Analysis', detail: 'Business · Market research',
    icon: <path d="M14 2H5v20h14V7zM14 2v6h5M8 17v-3m4 3v-6m4 6v-4"/> },
  review: { label: 'Decision review', detail: 'Goals · Forecasting studio',
    icon: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></> },
};

// Only the paired deployment has a private reader. Offline files stay self-contained.
function destination(page: Page) {
  if (page === 'knowledge') return 'https://' + location.hostname + ':8462/knowledge';
  const base = location.port === '8462' && location.protocol === 'https:'
    ? 'https://' + location.hostname + ':8452/' : './';
  return base + page + '.html';
}

function WorkspaceLink({ page, active }: { page: Page; active: Page }) {
  const { label, detail, icon } = links[page];
  const current = page === active;
  return (
    <a aria-current={current ? 'page' : undefined} href={current ? undefined : destination(page)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={detail ? 1.7 : 1.8} aria-hidden="true">{icon}</svg>
      {detail ? <span><b>{label}</b><small>{detail}</small></span> : label}
    </a>
  );
}

export function Workspace({ active = 'today', navigation, children, label = 'Sample data' }: { active?: Page; label?: string; navigation?: ReactNode; children: ReactNode }) {
  return (
    <div className="shell">
      <a className="skip" href="#main-content">Skip to content</a>
      <div className="sidebar">
        <div className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M2 14 10 9v17l-8 5zM13 7l8-5v24l-8 5z"/><path d="m24 17 6-4v13l-6 4z"/>
          </svg>
          Intelli
        </div>
        <nav className="workspace-nav" aria-label="Workspaces">
          {navigation ?? <>
          <h2 className="workspace-title">Workspace</h2>
          <WorkspaceLink page="today" active={active}/>
          {(active === 'knowledge' || (location.protocol === 'https:' && location.port === '8452')) &&
            <WorkspaceLink page="knowledge" active={active}/>}
          <h3>Tools</h3>
          <WorkspaceLink page="filing-desk" active={active}/>
          <WorkspaceLink page="review" active={active}/>
          </>}
        </nav>
      </div>
      <span className="sample shell-note">{label}</span>
      <main className="column" id="main-content" tabIndex={-1}>{children}</main>
    </div>
  );
}

export function Panel({ title, icon: Icon, children, className }: {
  title: string; icon?: LucideIcon; children: ReactNode; className?: string;
}) {
  return <section className={className ? 'panel ' + className : 'panel'}><h2>{Icon && <Icon size={18} aria-hidden="true"/>}{title}</h2>{children}</section>;
}
