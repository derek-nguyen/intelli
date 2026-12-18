import { Workspace } from './Workspace';

type Item = { title: string; detail: string };
type Event = Item & { start: Date };
type Source<T> = { refreshed: Date; items: T[] } | null;
export type Briefing = { calendar: Source<Event>; priorities: Source<Item> };

const time = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const validDate = (value: unknown): value is Date => value instanceof Date && Number.isFinite(value.valueOf());

export function samples(now: Date) {
  const start = (hour: number, offset = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour);
  return {
    priorities: { refreshed: now, items: [
      { title: 'Interview a potential buyer', detail: 'Business · Forecasting studio' },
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
  const List = calendar ? 'ul' : 'ol';
  return (
    <section className="group" id={kind} aria-labelledby={kind + '-title'}>
      <div className="heading">
        <h2 id={kind + '-title'}>{calendar ? 'Up next' : 'Top priorities'} <span className="count">{result.items?.length}</span></h2>
        <p className="source" data-state={result.state}>
          {(calendar ? 'Calendar' : 'Tasks') + (timestamp ? ' · Refreshed ' + timestamp : '')}
        </p>
      </div>
      <List className={calendar ? 'schedule' : 'priorities'}>
        {result.items?.map((item, index) => (
          <li key={index} className={calendar ? 'session' : 'item'}>
            {item.marker}<div><b>{item.title}</b><small>{item.detail}</small></div>
          </li>
        )) ?? <li className="message">{result.message}</li>}
      </List>
    </section>
  );
}

export function Today({ now, briefing }: { now: Date; briefing: Briefing }) {
  return (
    <Workspace active="today">
      <header className="page-bar">
        <h1>Today</h1>
        <p className="subtitle" id="date">{now.toLocaleDateString('en-US', { dateStyle: 'full' })}</p>
      </header>
      <AgendaGroup kind="calendar" source={briefing.calendar} now={now}/>
      <AgendaGroup kind="priorities" source={briefing.priorities} now={now}/>
    </Workspace>
  );
}
