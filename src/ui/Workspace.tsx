import type { ReactNode } from 'react';

type Page = 'today' | 'review' | 'filing-desk';

const links = {
  today: { label: 'Home', detail: '', icon: <path strokeLinejoin="round" d="M3 10 12 3l9 7v11h-6v-7H9v7H3z"/> },
  'filing-desk': { label: 'SEC Filing Analysis', detail: 'Business · Market research',
    icon: <path d="M14 2H5v20h14V7zM14 2v6h5M8 17v-3m4 3v-6m4 6v-4"/> },
  review: { label: 'Decision review', detail: 'Goals · Forecasting studio',
    icon: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></> },
};

function WorkspaceLink({ page, active }: { page: Page; active: Page }) {
  const { label, detail, icon } = links[page];
  const current = page === active;
  return (
    <a aria-current={current ? 'page' : undefined} href={current ? undefined : './' + page + '.html'} aria-label={current ? label : undefined}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={detail ? 1.7 : 1.8} aria-hidden="true">{icon}</svg>
      {detail ? <span><b>{label}</b><small>{detail}</small></span> : label}
      {detail && <svg className="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M3 12h17m-7-7 7 7-7 7"/>
      </svg>}
    </a>
  );
}

export function Workspace({ active = 'today', navigation, children, label = 'Sample data' }: { active?: Page; label?: string; navigation?: ReactNode; children: ReactNode }) {
  return (
    <div className="shell">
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
          <h3>Tools</h3>
          <WorkspaceLink page="filing-desk" active={active}/>
          <WorkspaceLink page="review" active={active}/>
          </>}
        </nav>
      </div>
      <span className="sample shell-note">{label}</span>
      <main className="column">{children}</main>
    </div>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel"><h2>{title}</h2>{children}</section>;
}
