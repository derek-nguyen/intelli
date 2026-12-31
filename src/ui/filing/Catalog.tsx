import type { CatalogEntry, Finding } from './filing.ts';
import { filingCatalog, filingCatalogReviews } from './sample-catalog.ts';

export function catalogMatches(f: Finding) {
  const review = Object.hasOwn(filingCatalogReviews, f?.id) ? filingCatalogReviews[f.id] : undefined;
  return (review?.links || []).map(([slug, relationship, reason]) => {
    const record = filingCatalog.find(item => item.path === 'wiki/business/opportunities/' + slug + '.md');
    return {...record!, relationship, reason};
  });
}
function catalogKey(value: unknown) {
  return String(value).toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
}
function catalogLabel(value: string) {
  const text = String(value).replace(/-/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function Idea({record}: {record: CatalogEntry}) {
  return <a href={record.url} target="_blank" rel="noopener noreferrer">{record.title} ↗</a>;
}
function Meta({record}: {record: CatalogEntry}) {
  return <span className="fd-catalog-meta">{catalogLabel(record.status)} · {catalogLabel(record.evidence)}
    {record.date && <> · <time dateTime={record.date}>{record.date}</time></>}</span>;
}
function Results({query}: {query: string}) {
  const terms = catalogKey(query).split(' ').filter(Boolean);
  const matches = filingCatalog.filter(record => {
    const searchable = catalogKey([record.title, record.path.split('/').pop()!.slice(0, -3), record.status, record.evidence, record.date].join(' '));
    return terms.every(term => searchable.includes(term));
  });
  const count = matches.length;
  const list = (records: CatalogEntry[]) => <ul className="fd-catalog-list">{records.map(record =>
    <li key={record.path}><Idea record={record}/><Meta record={record}/>
      <button type="button" className="attach-idea" data-link-index={filingCatalog.indexOf(record)}>Link to finding</button>
    </li>)}</ul>;
  const remaining = count - 4;
  return <>
    <p className="fd-catalog-count" aria-live="polite">{count} of {filingCatalog.length} ideas</p>
    {count ? list(matches.slice(0,4)) : <p className="fd-catalog-empty">No matches. Try a buyer, topic or evidence level.</p>}
    {remaining > 0 && <details><summary>Show {remaining} more {remaining === 1 ? 'idea' : 'ideas'}</summary>{list(matches.slice(4))}</details>}
  </>;
}
export function Catalog({f, query, onSearch}: {f: Finding; query: string; onSearch(query: string): void}) {
  const review = Object.hasOwn(filingCatalogReviews, f.id) ? filingCatalogReviews[f.id] : undefined;
  const matches = catalogMatches(f);
  return <div className="fd-catalog">
    <section><h2>Catalog check</h2>
      {matches.length ? <ul className="fd-catalog-list">{matches.map(match =>
        <li key={match.path}><span className="fd-catalog-kind">{match.relationship}</span><Idea record={match}/>
          <p>{match.reason}</p><Meta record={match}/></li>)}</ul> :
        <p>{review?.note || 'This finding has no reviewed links yet. Search the catalog to check for overlap.'}</p>}
    </section>
    <section className="fd-catalog-search"><label>Search all cataloged ideas
      <input type="search" data-catalog-search="" placeholder="Title, status or evidence" value={query} onChange={event => onSearch(event.target.value)}/>
    </label><p className="fd-catalog-meta">Catalog snapshot · Dec 12, 2026</p>
      <div data-catalog-results=""><Results query={query}/></div>
    </section>
  </div>;
}
