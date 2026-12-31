import type { CatalogEntry, Finding } from './filing.ts';
import { filingCatalog, filingCatalogReviews } from './sample-catalog.ts';

export function catalogMatches(f: Finding) {
  const review = Object.hasOwn(filingCatalogReviews, f?.id) ? filingCatalogReviews[f.id] : undefined;
  return (review?.links || []).map(([slug, relationship, reason]) => {
    const record = filingCatalog.find(item => item.path === 'wiki/business/opportunities/' + slug + '.md');
    return {...record!, relationship, reason};
  });
}
function catalogEscape(value: unknown) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[character]!);
}
function catalogKey(value: unknown) {
  return String(value).toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
}
function catalogLabel(value: string) {
  const text = String(value).replace(/-/g, ' ');
  return catalogEscape(text.charAt(0).toUpperCase() + text.slice(1));
}
function catalogLink(record: CatalogEntry) {
  return '<a href="' + catalogEscape(record.url) + '" target="_blank" rel="noopener noreferrer">' +
    catalogEscape(record.title) + ' ↗</a>';
}
function catalogMeta(record: CatalogEntry) {
  return catalogLabel(record.status) + ' · ' + catalogLabel(record.evidence) +
    (record.date ? ' · <time datetime="' + catalogEscape(record.date) + '">' + catalogEscape(record.date) + '</time>' : '');
}
function catalogResultHTML(query: string) {
  const terms = catalogKey(query).split(' ').filter(Boolean);
  const matches = filingCatalog.filter(record => {
    const searchable = catalogKey([record.title, record.path.split('/').pop()!.slice(0, -3), record.status, record.evidence, record.date].join(' '));
    return terms.every(term => searchable.includes(term));
  });
  const count = matches.length;
  const countLine = '<p class="fd-catalog-count" aria-live="polite">' + count + ' of ' + filingCatalog.length +
    ' ideas</p>';
  if (!count) return countLine + '<p class="fd-catalog-empty">No matches. Try a buyer, topic or evidence level.</p>';
  const list = (records: CatalogEntry[]) => '<ul class="fd-catalog-list">' + records.map(record =>
    '<li>' + catalogLink(record) + '<span class="fd-catalog-meta">' + catalogMeta(record) + '</span><button type="button" class="attach-idea" data-link-index="'+filingCatalog.indexOf(record)+'">Link to finding</button></li>'
  ).join('') + '</ul>';
  const limit = 4;
  const remaining = count - limit;
  return countLine + list(matches.slice(0, limit)) + (remaining > 0 ?
    '<details><summary>Show ' + remaining + ' more ' + (remaining === 1 ? 'idea' : 'ideas') + '</summary>' +
    list(matches.slice(limit)) + '</details>' : '');
}
export function catalogHTML(f: Finding, query = '') {
  const review = Object.hasOwn(filingCatalogReviews, f?.id) ? filingCatalogReviews[f.id] : undefined;
  const matches = catalogMatches(f);
  const matchList = matches.length ? '<ul class="fd-catalog-list">' + matches.map(match =>
    '<li><span class="fd-catalog-kind">' + catalogEscape(match.relationship) + '</span>' + catalogLink(match) +
    '<p>' + catalogEscape(match.reason) + '</p><span class="fd-catalog-meta">' + catalogMeta(match) + '</span></li>'
  ).join('') + '</ul>' : '<p>' + catalogEscape(review?.note || 'This finding has no reviewed links yet. Search the catalog to check for overlap.') + '</p>';
  return '<div class="fd-catalog"><section><h2>Catalog check</h2>' + matchList +
    '</section><section class="fd-catalog-search"><label>Search all cataloged ideas' +
    '<input type="search" data-catalog-search placeholder="Title, status or evidence" value="' + catalogEscape(query) + '"></label>' +
    '<p class="fd-catalog-meta">Catalog snapshot · Dec 12, 2026</p><div data-catalog-results>' + catalogResultHTML(query) + '</div></section></div>';
}
export function catalogSearch(root: HTMLElement, query: string) {
  const results = root.querySelector('[data-catalog-results]');
  if (results) results.innerHTML = catalogResultHTML(query);
}
