export interface Filing {
  ticker: string;
  company: string;
  period: string;
  url: string;
  form: string;
  filed?: string;
  text: string;
}

export function importBox() {
  return '<details class="import-box"><summary>Load a filing bundle</summary><p>Choose the JSON produced by the SEC filing downloader. Select a filing to scan its text.</p>'+
    '<label>SEC source bundle (.json)<input type="file" accept=".json,application/json" id="fi-bundle"></label>'+
    '<div id="fi-import-list" aria-live="polite"></div></details>';
}

export function parseBundle(text: string) {
  const importedSources: Filing[] = [];
  const data=JSON.parse(text);
  if(data?.format!=='filing-desk-sources-v1' || !Array.isArray(data.filings) || data.filings.length>16) {
    return {error:'Choose a filing-desk-sources-v1 bundle with up to 16 filings.'};
  }
  let skipped=0;
  const seen=new Set();
  for(const d of data.filings) {
    if(!d || !['10-K','10-Q'].includes(d.form) || typeof d.text!=='string' || !d.text.trim() || d.text.length>2000000 ||
       typeof d.ticker!=='string' || typeof d.company!=='string' || typeof d.period!=='string' || typeof d.url!=='string' ||
       typeof d.accession!=='string' || !/^\d{10}-\d{2}-\d{6}$/.test(d.accession) || seen.has(d.accession)) {skipped++;continue;}
    let url;
    try{url=new URL(d.url);}catch{skipped++;continue;}
    if(url.protocol!=='https:'||url.hostname!=='www.sec.gov'||url.username||url.password||url.port||
        !url.pathname.toLowerCase().startsWith('/archives/edgar/data/')||!url.pathname.includes('/'+d.accession.replaceAll('-','')+'/')){skipped++;continue;}
    seen.add(d.accession);importedSources.push(d);
  }
  const notices=[];
  if(skipped)notices.push(skipped+' malformed or duplicate filing(s) skipped.');
  if(Array.isArray(data.errors)) for(const e of data.errors.slice(0,20)) {
    if(typeof e?.message==='string')notices.push([e.ticker,e.form,e.message].filter(x=>typeof x==='string').join(' · ').slice(0,260));
  }
  return {filings: importedSources, notices};
}
