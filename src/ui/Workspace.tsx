import { BookOpen, CalendarDays, ChartColumn, FileChartColumn, History, House, Settings, Layers, Lightbulb, Target, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

type Page = 'workspace' | 'settings' | 'knowledge' | 'today' | 'review' | 'goals' | 'filing-desk';

function destination(page: Page, prefix?:string) {
  if (page === 'knowledge') return '/knowledge';
  prefix ??= location.pathname.startsWith('/knowledge') ? '/' : './';
  return prefix + (page === 'goals' ? 'review.html#goals' : page + '.html');
}

export function Brand() {
  return <div className="brand">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M2 14 10 9v17l-8 5zM13 7l8-5v24l-8 5z"/><path d="m24 17 6-4v13l-6 4z"/>
    </svg>
    Intelli
  </div>;
}

const sections: [Page,string,LucideIcon][] = [
  ['today','Home',House], ['knowledge','Knowledge Base',BookOpen],
  ['goals','Goals',Target], ['review','Opportunities',Lightbulb],
];

const ownerSections = [
  ['workspace', 'Workspace', House], ['knowledge', 'Knowledge Base', BookOpen],
  ['goals', 'Goals', Target], ['settings', 'Settings', Settings],
] as const;

export function OwnerSections({active}: {active: Page}) {
  const [opening, setOpening] = useState('');
  useEffect(() => {
    const reset = () => setOpening('');
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);
  return <nav className="intelli-sections owner-sections" aria-label="Workspaces">
    <Brand/>
    {ownerSections.map(([page, label, Icon]) =>
      <a key={page} href={page === 'knowledge' ? '/knowledge/' : '/' + page}
        aria-current={page === active ? 'page' : undefined}
        aria-busy={opening === label || undefined}
        onClick={event => {
          if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          if (page === active) event.preventDefault();
          else setOpening(label);
        }}>
        <Icon aria-hidden="true" size={18}/>{label}
      </a>
    )}
    {opening && <span className="opening" role="status">Opening {opening}…</span>}
  </nav>;
}

export function Sections({active, prefix}: {active: Page; prefix?:string}) {
  if (document.body.dataset.hosted) return <OwnerSections active={active}/>;
  const paired = active === 'knowledge' || (location.protocol === 'https:' && location.port === '8452');
  return <nav className="intelli-sections" aria-label="Workspaces">
    <Brand/>
    {sections.map(([page, label, Icon]) => {
      if (page === 'knowledge' && !paired) return null;
      const selected = active === page || (active === 'filing-desk' && page === 'review');
      return <a key={page} aria-current={selected ? 'page' : undefined}
        href={page === active ? undefined : destination(page, prefix)}>
        <Icon size={18} aria-hidden="true"/>{label}
      </a>;
    })}
  </nav>;
}

function LocalLinks({active}: {active: Page}) {
  if (active === 'goals') return <>
    <h2>Goals</h2>
    <a href="#goals"><ChartColumn/>Income milestones</a>
    <a href="#skills"><BookOpen/>Evidence and skills</a>
  </>;
  return <>
    {active === 'today' && <>
      <h2>Today</h2>
      <a href="#priorities"><Layers/>Needs attention</a>
      <a href="#calendar"><CalendarDays/>Upcoming</a>
    </>}
    <h2>Opportunities</h2>
    <a href={active === 'review' ? undefined : destination('review')}
      aria-current={active === 'review' ? 'location' : undefined}><History/>Decision review</a>
    <a href={destination('filing-desk')}><FileChartColumn/>
      <span>SEC Filing Analysis<small>Business · Market research</small></span>
    </a>
  </>;
}

export function Workspace({ active = 'today', navigation, children, label = 'Sample data' }: {
  active?: Page; navigation?: ReactNode; children: ReactNode; label?: string;
}) {
  // The separate, authenticated studio supplies its own destinations.
  const studio = navigation != null && active !== 'knowledge' && !document.body.dataset.hosted;
  return (
    <div className={studio ? 'shell' : 'shell integrated'}>
      <a className="skip" href="#main-content" onClick={event=>{
        // Fragment IDs also select review views and private notes.
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}>Skip to content</a>
      {studio ? <Brand/> : <Sections active={active}/>}
      <nav className="workspace-nav" aria-label={studio ? 'Workspaces' : 'Section navigation'}>
        {navigation ?? <LocalLinks active={active}/>}
      </nav>
      <span className="sample shell-note">{label}</span>
      <main className="column" id="main-content" tabIndex={-1}>{children}</main>
    </div>
  );
}

export function Panel({ title, icon: Icon, children, className, id }: {
  title: string; icon?: LucideIcon; children: ReactNode; className?: string; id?: string;
}) {
  return <section id={id} className={className ? 'panel ' + className : 'panel'}><h2>{Icon && <Icon size={18} aria-hidden="true"/>}{title}</h2>{children}</section>;
}
