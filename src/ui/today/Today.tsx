import { useId, useRef, type ReactNode } from 'react';
import { Workspace } from '../Workspace';

type Note = { title: string; date: string; excerpt: string; body: string };
type Item = { title: string; detail: string; note?: Note };
type Event = Item & { start: Date };
type Source<T> = { refreshed: Date; items: T[] } | null;
export type Briefing = { calendar: Source<Event>; priorities: Source<Item> };

const time = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const validDate = (value: unknown): value is Date => value instanceof Date && Number.isFinite(value.valueOf());

export function samples(now: Date) {
  const start = (hour: number, offset = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour);
  return {
    priorities: { refreshed: now, items: [
      { title: 'Prepare for the buyer interview', detail: 'Forecasting studio · 10:00 AM',
        note: {
          title: 'Buyer interview notes',
          date: start(9, -1).toLocaleDateString('en-US', {month:'short', day:'numeric'}),
          excerpt: 'Spreadsheet reconciliation takes two hours.',
          body: 'Ask the buyer to walk through the last reconciliation. Which steps took the longest, and how did they check the final numbers?',
        },
      },
      { title: 'Review the ownership income gap', detail: 'Finance · Income goals' },
      { title: 'Prepare a demand forecast', detail: 'Learning · Operations portfolio' },
    ] },
    calendar: { refreshed: now, items: [
      { title: 'Forecasting workshop', detail: '60 min · Online', start: start(14) },
      { title: 'Morning planning', detail: '15 min · Focus time', start: start(8) },
      { title: 'Buyer interview', detail: '30 min · Video call', start: start(10) },
      { title: 'Portfolio review', detail: '45 min · Focus time', start: start(9, 1) },
    ] },
  };
}

function Detail({ action, title, children }: { action: string; title: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return <>
    <button type="button" className="detail-action" aria-haspopup="dialog"
      onClick={event => {
        // Touch activation in WebKit may leave focus on the document.
        event.currentTarget.focus({preventScroll:true});
        dialog.current?.showModal();
      }}>{action}</button>
    <dialog className="home-detail" ref={dialog} aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{title}</h2>
        <button type="button" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      {children}
    </dialog>
  </>;
}

function Week({ now, events }: { now: Date; events: Event[] }) {
  // Use local calendar dates so DST and year boundaries do not shift the week.
  const monday = now.getDate() - (now.getDay() + 6) % 7;
  const start = new Date(now.getFullYear(), now.getMonth(), monday);
  const end = new Date(now.getFullYear(), now.getMonth(), monday + 7);
  const week = events.filter(({start: date}) => date >= start && date < end)
    .sort((a,b) => a.start.valueOf() - b.start.valueOf());
  return <Detail action="View week" title="This week">
    {week.length ? <ul>{week.map(({title, detail, start}, i) =>
      <li key={i}>
        <time dateTime={start.toISOString()}>
          {start.toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'})} · {time(start)}
        </time>
        <strong>{title}</strong>
        <span>{detail}</span>
      </li>
    )}</ul> : <p>No events this week.</p>}
  </Detail>;
}

function InterviewNote({ note }: { note: Note }) {
  if (![note.title, note.date, note.excerpt, note.body].every(value => typeof value === 'string' && value.trim())) return null;
  return <div className="priority-note">
    <blockquote>
      <p>{note.excerpt}</p>
      <footer>
        <svg aria-hidden="true" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6">
          <path d="M14 3H5v18h14V8l-5-5v5h5M8 12h8M8 16h6"/>
        </svg>
        {note.title} · {note.date}
      </footer>
    </blockquote>
    <Detail action="Open interview notes" title={note.title}>
      <p className="subtitle">Sample note · {note.date}</p>
      <p>{note.excerpt}</p>
      <p>{note.body}</p>
    </Detail>
  </div>;
}

type GroupProps = { now: Date } & (
  { kind: 'calendar'; source: Source<Event> } | { kind: 'priorities'; source: Source<Item> }
);

export function AgendaGroup(props: GroupProps) {
  const { kind, source, now } = props;
  const calendar = kind === 'calendar';
  const sameDay = (date: Date) => date.toDateString() === now.toDateString();
  const refreshed = source?.refreshed;
  const timestamp = validDate(refreshed)
    ? (sameDay(refreshed) ? '' : refreshed.toLocaleDateString('en-US') + ' ') + time(refreshed)
    : null;

  function rows() {
    if (!source || !timestamp || source.refreshed > now || !Array.isArray(source.items) ||
      !source.items.every(item => typeof item?.title === 'string' && item.title.trim() &&
        typeof item.detail === 'string' && (!calendar || ('start' in item && validDate(item.start))))) {
      return { state: 'unavailable', message: calendar ? 'Calendar unavailable.' : 'Priorities unavailable.' };
    }
    if (!sameDay(source.refreshed)) {
      return { state: 'outdated', message: 'Outdated source. Refresh needed for today’s review.' };
    }
    const items = calendar
      ? source.items.filter(item => sameDay(item.start) && item.start >= now)
          .sort((a, b) => a.start.valueOf() - b.start.valueOf())
          .map(item => ({ ...item, marker: <time>{time(item.start)}</time> }))
      : source.items.map((item, index) => ({ ...item, marker: <span className="rank">{index + 1}</span> }));
    return items.length ? { state: 'current', items }
      : { state: 'empty', message: calendar ? 'No upcoming events today.' : 'No priorities today.' };
  }

  const result = rows();
  const entries = result.items?.map((item, index) => (
    <li key={index} className={calendar ? 'session' : index === 0 ? 'item lead' : 'item'}>
      {item.marker}
      <div>
        <b>{item.title}</b>
        <small>{item.detail}</small>
        {!calendar && index === 0 && item.note && <InterviewNote note={item.note}/>}
      </div>
    </li>
  ));
  const List = calendar ? 'ul' : 'ol';
  return (
    <section className="group" id={kind} aria-labelledby={kind + '-title'}>
      <div className="heading">
        <h2 id={kind + '-title'}>{calendar ? 'Upcoming' : 'Needs attention'} <span className="count">{result.items?.length}</span></h2>
        {calendar && source && (result.state === 'current' || result.state === 'empty') &&
          <Week now={now} events={source.items}/>}
        <p className="source" data-state={result.state}>
          {(calendar ? 'Calendar' : 'Tasks') + (timestamp ? ' · Refreshed ' + timestamp : '')}
        </p>
      </div>
      <List className={calendar ? 'schedule' : 'priorities'}>
        {entries ? (calendar ? entries : entries.slice(0, 1)) : <li className="message">{result.message}</li>}
      </List>
      {!calendar && entries && entries.length > 1 && <>
        <h3 className="other-work" id="other-work-title">Other work</h3>
        <ol className="priorities" start={2} aria-labelledby="other-work-title">
          {entries.slice(1)}
        </ol>
      </>}
    </section>
  );
}

export function Today({ now, briefing }: { now: Date; briefing: Briefing }) {
  return (
    <Workspace active="today">
      <header className="page-bar">
        <h1>Home</h1>
        <p className="subtitle" id="date">{now.toLocaleDateString('en-US', { dateStyle: 'full' })}</p>
      </header>
      <AgendaGroup kind="priorities" source={briefing.priorities} now={now}/>
      <AgendaGroup kind="calendar" source={briefing.calendar} now={now}/>
    </Workspace>
  );
}
