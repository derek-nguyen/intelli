import type { Finding, Packet, SourceFact } from './filing.ts';

export function SourceLink({label,url}: {label: string; url: string}) {
  return <a href={url} target="_blank" rel="noopener noreferrer">{label} ↗</a>;
}

export function Evidence({packet, excerpt}: {packet: Packet; excerpt: boolean}) {
  const groups = new Map<string,SourceFact[]>();
  for (const fact of packet.sourceFacts) {
    const key = excerpt ? fact.label : fact.group;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(fact);
  }
  return <section className="fd-evidence" aria-label="Evidence and decision">
    <h3>{packet.decision}</h3>
    <dl><dt>Decisive unknown</dt><dd>{packet.unknown}</dd><dt>Next test</dt><dd>{packet.nextTest}</dd>
      <dt>Stop or reopen if</dt><dd>{packet.stop}</dd></dl>
    {!excerpt && (groups.size ? <h4>Sources by publisher</h4> : <p>No source supplied.</p>)}
    {[...groups].map(([publisher,facts]) => <details key={publisher} className="ev-group">
      <summary>{publisher} {!excerpt && <small>{facts.length} {facts.length===1?'source':'sources'}</small>}</summary>
      {facts.map((fact,index) => <div key={index} className="ev-source">
        {excerpt ? <>
          <blockquote>{fact.statement}</blockquote><p>{fact.independence}</p>
          <p>{[fact.period,fact.section,fact.accession].filter(Boolean).join(' · ')}</p>
          <SourceLink label="Open filing" url={fact.url}/>
        </> : <>
          <SourceLink label={fact.label} url={fact.url}/>
          <p>{fact.statement}</p><p className="ev-origin">{fact.independence}</p>
          <p className="ev-locator">{fact.section}<br/>
            {[fact.period,fact.filed && 'Filed '+fact.filed,fact.accessed && 'Checked '+fact.accessed].filter(Boolean).join(' · ')}
            {fact.accession && <><br/>Accession {fact.accession}</>}</p>
        </>}
      </div>)}
    </details>)}
  </section>;
}

export function FindingActions({saved,brief}: {saved: boolean; brief: boolean}) {
  return <div className="finding-actions">
    <button id="fi-save" type="button" className="star" aria-pressed={saved}
      aria-label={saved?'Shortlisted, remove from shortlist':'Shortlist finding'}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill={saved?'currentColor':'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
        <path d="M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9z"/>
      </svg>{saved?'Shortlisted':'Shortlist'}
    </button>
    {!brief && <details><summary id="fi-more">More</summary><button id="fi-brief" type="button">Export brief</button></details>}
  </div>;
}

export function Brief({text}: {text: string}) {
  return <section className="brief-panel" aria-label="Export research brief">
    <h1>Export research brief</h1><p>Source-linked Markdown for this finding and its current ownership scenario.</p>
    <div className="brief-actions">
      <button type="button" data-copy="">Copy Markdown</button>
      {document.documentElement.hasAttribute('data-filing-standalone') && <button type="button" data-download="">Download .md</button>}
      <button type="button" data-return="">Back to finding</button>
    </div>
    <p className="feedback" id="fi-copy-status" aria-live="polite"/>
    <label>Markdown<textarea id="fi-output" readOnly spellCheck={false} rows={17} value={text}/></label>
  </section>;
}

export function Comparison({rows,packet}: {rows: Finding[]; packet(f: Finding): Packet}) {
  return <section className="comparison-page"><h1>Compare shortlist</h1>
    <p>Compare the evidence, buyer access and time to a measurable paid test.</p>
    {rows.map(f => {
      const p=packet(f), buyer=f.test?.find(([key])=>/buyer|customer/i.test(key));
      return <article key={f.id} className="comparison">
        <button data-open={f.id} type="button">{f.name} ↗</button>
        <dl><dt>Likely buyer</dt><dd>{buyer?.[1] || 'Unverified'}</dd>
          <dt>Best available evidence</dt><dd>{p.sourceFacts[0]?.statement || 'Unverified'}</dd>
          <dt>Biggest unknown</dt><dd>{p.unknown}</dd><dt>Cheapest next test</dt><dd>{p.nextTest}</dd></dl>
      </article>;
    })}
  </section>;
}
