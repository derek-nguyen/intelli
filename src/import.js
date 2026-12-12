  let importedSources = [];
  let importSequence = 0;
  function importBox() {
    return '<details class="import-box"><summary>Load a filing bundle</summary><p>Choose the JSON produced by the SEC filing downloader. Select a filing to scan its text.</p>'+
      '<label>SEC source bundle (.json)<input type="file" accept=".json,application/json" id="fi-bundle"></label>'+
      '<div id="fi-import-list" aria-live="polite"></div></details>';
  }
  async function loadBundle(file) {
    const sequence=++importSequence;
    const list=get('import-list');
    importedSources=[];
    list.textContent='';intakeResult=null;showResults();
    get('intake-feedback').textContent='';
    if(!file)return;
    if(file.size>16*1024*1024){list.textContent='The file exceeds the 16 MiB bundle limit.';return;}
    try {
      const data=JSON.parse(await file.text());
      if(sequence!==importSequence)return;
      if(data?.format!=='filing-desk-sources-v1' || !Array.isArray(data.filings) || data.filings.length>16) {
        list.textContent='Choose a filing-desk-sources-v1 bundle with up to 16 filings.';return;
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
      list.innerHTML='<p>'+importedSources.length+' filing'+(importedSources.length===1?'':'s')+' available.</p>'+
        importedSources.map((d,i)=>'<div class="import-item"><span>'+html(d.ticker)+' · '+html(d.form)+' · '+html(d.period)+'</span><button class="import-action" data-import-index="'+i+'" type="button">Scan filing</button></div>').join('')+
        (notices.length?'<p>'+notices.map(html).join('<br>')+'</p>':'');
    } catch {
      if(sequence===importSequence)list.textContent='This file could not be read as a filing source bundle.';
    }
  }
  function scanImported(index) {
    const doc=importedSources[index];if(!doc)return;
    const fields={ticker:doc.ticker,company:doc.company,period:doc.period,url:doc.url,section:doc.form+' narrative',text:doc.text,origin:'bundle',filed:doc.filed,form:doc.form};
    intakeResult=intakeDocument(fields,state.clips);
    showResults();
    const message=intakeResult.error || ('Scanned '+doc.ticker+' '+doc.form+' for '+doc.period+'. '+intakeResult.candidates.length+' candidate passages shown.');
    get('intake-feedback').textContent=message;get('status').textContent=message;
    get('intake-feedback').scrollIntoView?.({block:'nearest'});
  }
