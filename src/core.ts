import { findings, sources } from './beverage.ts';
import { scanFilingKeys, extraFindings, scanMeta, evidencePacket, evidenceHTML } from './evidence.ts';
import type { Finding, StudyItem } from './filing.ts';
import { catalogMatches, catalogHTML, catalogSearch } from './catalog.ts';
import { filingCatalog } from './sample-catalog.ts';
import { ownerChange, ownerHTML, ownerRestore, ownerSummary } from './ownership.ts';
import { intakeDocument, intakeFinding, intakeFormHTML, intakeKeep, intakeMeta, intakePacket,
  intakeRestore, intakeResultsHTML, intakeSubmit, type Clip, type ScanResult } from './intake.ts';
import { importBox, parseBundle, type Filing } from './import.ts';

type Ownership = ReturnType<typeof ownerRestore>;
interface Workspace {
  id: string;
  view: string;
  scan: string;
  section: string;
  saved: string[];
  sources: boolean;
  clips: Clip[];
  ownership: Ownership;
  reviews: Record<string, string>;
  linked: Record<string, string>;
  verified: string[];
}
interface SavedState {
  privateContent: Workspace & { kind: string };
}

declare global {
  interface Window {
    openai?: {
      widgetState?: SavedState | null;
      setWidgetState?(next: SavedState): Promise<void>;
    };
  }
  interface WindowEventMap {
    'openai:set_globals': CustomEvent<{ globals?: { widgetState?: SavedState } }>;
  }
}

const root = document.getElementById('filing-inbox')!;
function get(id: 'output'): HTMLTextAreaElement;
function get(id: 'scan' | 'picker'): HTMLSelectElement;
function get(id: string): HTMLElement;
function get(id: string) {
  return root.querySelector<HTMLElement>('#fi-' + id)!;
}

const sections: Record<string, string> = {evidence:'Evidence', test:'Buyer test', fit:'Ownership fit', catalog:'Catalog check'};
const reviews: Record<string, string> = {open:'Unreviewed', investigate:'Investigate', related:'Use existing research', setAside:'Set aside'};
const html = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
const routeNames: Record<string, string> = {review:'Inbox', saved:'Shortlist', compare:'Compare shortlist', intake:'Scan a filing'};
const knownScans: Record<string, string> = {all:'All scans',beverage:'Beverage brands',industrial:'Industrial supply',manual:'Your filings'};
findings.push(...extraFindings);

let state: Workspace = {id:'region', view:'review', scan:'all', section:'evidence', saved:[], sources:false, clips:[], ownership:ownerRestore(), reviews:{}, linked:{}, verified:[]};
let briefOpen = false;
let intakeResult: ScanResult | null = null;
let removed: {
  clip: Clip; saved: boolean; review?: string; owner?: Ownership['byFinding'][string];
  linked?: string; verified: boolean;
} | null = null;
let catalogQuery = '';
const allFindings = () => [...findings, ...state.clips.map(intakeFinding)];
const clipFor = (finding: Finding) => state.clips.find(clip => clip.id === finding.id);
function metadata(f: Finding) { const c = clipFor(f); return c ? intakeMeta(c) : scanMeta(f); }
function packet(f: Finding) { const c = clipFor(f); return c ? intakePacket(c) : evidencePacket(f); }
function listForView() {
  const all = allFindings();
  if (state.view==='saved' || state.view==='compare') return all.filter(f=>state.saved.includes(f.id));
  return state.scan==='all' ? all : all.filter(f=>metadata(f).scanId===state.scan);
}
function snapshot() {
  return {modelContent:{finding:state.id,section:state.section,shortlisted:state.saved},privateContent:{...state,kind:'filing-workbench-v2'}};
}
function fitsState() {
  return new TextEncoder().encode(JSON.stringify(snapshot())).length < 15000;
}
function persist() {
  window.openai?.setWidgetState?.(snapshot())?.catch(()=>{get('status').textContent='The host could not save this workspace. Export briefs to keep your work.';});
}
function restore(value?: SavedState | null) {
  const v=value?.privateContent;
  if (!v || !['filing-desk-v1','filing-inbox-v1','filing-workbench-v2'].includes(v.kind)) return;
  const clips=intakeRestore(v.clips);
  const ids=[...findings.map(f=>f.id),...clips.map(c=>c.id)];
  const ownership=ownerRestore(v.ownership);
  Object.keys(ownership.byFinding).filter(id=>!ids.includes(id)).forEach(id=>delete ownership.byFinding[id]);
  const saved=ids.filter(id=>Array.isArray(v.saved)&&v.saved.includes(id));
  const checked: Record<string,string> = {}, linked: Record<string,string> = {};
  for(const id of ids) if(Object.hasOwn(reviews,v.reviews?.[id])) checked[id]=v.reviews[id];
  for(const id of ids) if(filingCatalog.some(record=>record.path===v.linked?.[id]))linked[id]=v.linked[id];
  state={id:ids.includes(v.id)?v.id:'region',view:Object.hasOwn(routeNames,v.view)?v.view:'review',
    scan:Object.hasOwn(knownScans,v.scan)?v.scan:'all',section:Object.hasOwn(sections,v.section)?v.section:'evidence',
    sources:v.sources===true,clips,saved,ownership,reviews:checked,linked,verified:ids.filter(id=>Array.isArray(v.verified)&&v.verified.includes(id))};
}
const releaseLink = (label: string, url: string) => '<a href="'+html(url)+'" target="_blank" rel="noopener noreferrer">'+html(label)+' ↗</a>';
function studyItems(items: StudyItem[]) {
  return (items || []).map(([label,body,source])=>'<div class="entry"><h3>'+html(label)+'</h3><p>'+html(body)+'</p>'+
    (source && Object.hasOwn(sources,source)?releaseLink(...sources[source]):'')+'</div>').join('');
}
const suggestedGrowth: Record<string, string> = {
  promos:'Compare controller referrals with unaided trials. Among eligible controllers, count who completes a retailer close, pays for the next close, and how much staff time each path needs.',
  region:'Start with direct sales to private-label planning leads. Compare with a retailer adviser’s introduction. Count usable historical notices and paid replays per qualified lead in each channel.',
  freight:'Compare direct sales to logistics managers with referrals from independent freight advisers. Count clean invoice batches, paid audits, and adviser fees per qualified shipper.',
  tariff:'Reopen the buyer question only if another importer can document a recurring unpaid claim.'
};
function growth(f: Finding) { return packet(f).growth || suggestedGrowth[f.id] || ''; }
function buyerTest(f: Finding) {
  const route=growth(f);
  return studyItems(f.test)+(route?'<div class="entry"><h3>Growth route to test</h3><p>'+html(route)+'</p></div>':'');
}
function renderEvidence(f: Finding) {
  if (!clipFor(f)) return evidenceHTML(f);
  const p=packet(f);
  return '<section class="fd-evidence"><h3>'+html(p.decision)+'</h3><dl><dt>Decisive unknown</dt><dd>'+html(p.unknown)+'</dd><dt>Next test</dt><dd>'+html(p.nextTest)+'</dd><dt>Stop or reopen if</dt><dd>'+html(p.stop)+'</dd></dl>'+
    p.sourceFacts.map(fact=>'<details class="ev-group"><summary>'+html(fact.label)+'</summary><div class="ev-source"><blockquote>'+html(fact.statement)+'</blockquote>'+
    '<p>'+html(fact.independence)+'</p><p>'+html([fact.period,fact.section,fact.accession].filter(Boolean).join(' · '))+'</p>'+releaseLink('Open filing',fact.url)+'</div></details>').join('')+'</section>';
}
function candidateText(f: Finding) {
  const p=packet(f), m=metadata(f), lines=['# '+f.title,'',m.company+' · '+m.code+' · '+m.scanLabel,'',
    '## Decision',p.decision,'','Desk review: '+(reviews[state.reviews[f.id]]||reviews.open)+'.',
    'Personal source check: '+(state.verified.includes(f.id)?'you marked the filing as checked.':'not recorded.'),
    'Commercial evidence: no verified customer payment for this proposed offer in this packet.','',
    '## Finding',f.lead,'','## Sources and limits'];
  for(const fact of p.sourceFacts) {
    const quote=String(fact.statement);
    const fence='~'.repeat(Math.max(3,...Array.from(quote.matchAll(/~+/g),m=>m[0].length+1)));
    const factText=clipFor(f)?fact.label+'\n\n'+fence+'text\n'+quote+'\n'+fence:fact.label+' — '+quote;
    lines.push('', '- '+factText, '  '+fact.url,
      '  '+[fact.group,fact.period,fact.section,fact.accession&&'Accession '+fact.accession,fact.filed&&'Filed '+fact.filed,fact.accessed&&'Checked '+fact.accessed].filter(Boolean).join(' · '),
      '  '+fact.independence);
  }
  lines.push('','## Catalog check');
  const matches=catalogMatches(f);
  const linked=filingCatalog.find(r=>r.path===state.linked[f.id]);
  if(linked)lines.push('- Reviewer-linked idea: '+linked.title,'  '+linked.url);
  if(!matches.length&&!linked)lines.push('No reviewed related record is attached. Search the catalog before creating a new idea.');
  for(const match of matches) lines.push('- '+match.relationship+': '+match.title+' — '+match.reason,'  '+match.url);
  lines.push('','## Next buyer test',p.nextTest,'','Decision-changing unknown: '+p.unknown,'','Stop or reopen if: '+p.stop);
  for(const [label,body,key] of f.test || [])lines.push('- '+label+': '+body+(key&&sources[key]?' ('+sources[key][1]+')':''));
  if(growth(f))lines.push('','Growth hypothesis: '+growth(f));
  lines.push('','## Ownership fit',ownerSummary(f,state.ownership));
  return lines.join('\n');
}
function briefUI() {
  const download=document.documentElement.hasAttribute('data-filing-standalone')?'<button type="button" data-download>Download .md</button>':'';
  return '<section class="brief-panel" aria-label="Export research brief"><h1>Export research brief</h1><p>Source-linked Markdown for this finding and its current ownership scenario.</p>'+
    '<div class="brief-actions"><button type="button" data-copy>Copy Markdown</button>'+download+'<button type="button" data-return>Back to finding</button></div>'+
    '<p class="feedback" id="fi-copy-status" aria-live="polite"></p><label>Markdown<textarea id="fi-output" readonly spellcheck="false" rows="17"></textarea></label></section>';
}
async function copyBrief() {
  const field=get('output'), feedback=get('copy-status');
  if(!field)return;
  try {
    await navigator.clipboard.writeText(field.value);
    feedback.textContent='Copied to clipboard.';
  } catch {
    field.focus();field.select();
    let copied=false;
    try { copied=document.execCommand('copy'); } catch {}
    feedback.textContent=copied?'Copied to clipboard.':'Markdown selected. Use your device’s Copy command.';
  }
}
function properties(f: Finding) {
  const [department,topic]=f.meta.split(' · '), m=metadata(f);
  const reviewOptions=Object.entries(reviews).map(([key,label])=>'<option value="'+key+'"'+((state.reviews[f.id]||'open')===key?' selected':'')+'>'+html(label)+'</option>').join('');
  return '<aside class="properties" aria-label="Finding properties"><section class="property-summary"><h2>Properties</h2><div class="prop"><span class="dot '+html(f.tone || 'resolved')+'"></span>'+html(f.tag)+'</div>'+
    '<div class="prop">'+html(m.company)+'</div><div class="prop">'+html(department)+'</div></section>'+
    '<section class="review-choice"><label>My decision<select id="fi-disposition">'+reviewOptions+'</select></label>'+
    '<label class="verified"><input type="checkbox" id="fi-verified"'+(state.verified.includes(f.id)?' checked':'')+'>I checked the filing</label>'+
    (clipFor(f)?'<button class="remove-clip" type="button" data-remove>Remove excerpt</button>':'')+'</section>'+
    (topic?'<section class="project"><h2>Topic</h2><span class="label">'+html(topic)+'</span></section>':'')+'</aside>';
}
function findingActions(f: Finding) {
  const saved=state.saved.includes(f.id);
  return '<div class="finding-actions"><button id="fi-save" type="button" class="star" aria-pressed="'+saved+'" aria-label="'+
    (saved?'Shortlisted, remove from shortlist':'Shortlist finding')+'">'+
    '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="'+(saved?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9z"/></svg>'+
    (saved?'Shortlisted':'Shortlist')+'</button>'+
    (briefOpen?'':'<details><summary id="fi-more">More</summary><button id="fi-brief" type="button">Export brief</button></details>')+'</div>';
}
function record(f: Finding) {
  const choices=Object.entries(sections).map(([key,label])=>'<button data-section="'+key+'" aria-pressed="'+(state.section===key)+'" class="section-choice" type="button">'+html(label)+'</button>').join('');
  let content;
  switch(state.section) {
    case 'catalog': {
      const linked=filingCatalog.find(r=>r.path===state.linked[f.id]);
      content=(linked?'<div class="attached-idea"><b>Linked by you</b><p>'+releaseLink(linked.title,linked.url)+'</p><button class="attach-idea" data-unlink type="button">Remove link</button></div>':'')+catalogHTML(f,catalogQuery);break;
    }
    case 'fit': content='<h2>Ownership fit</h2>'+ownerHTML(f,state.ownership);break;
    case 'test': content='<h2>Buyer test</h2>'+buyerTest(f);break;
    default: content='<h2>Evidence</h2>'+renderEvidence(f);
  }
  return '<div class="record"><div class="body"><h1>'+html(f.title)+'</h1><p class="lead">'+html(f.lead)+'</p>'+
    findingActions(f)+'<section class="brief-sections" aria-label="Finding views">'+choices+'</section><section class="reading">'+content+'</section></div>'+properties(f)+'</div>';
}
function compareHTML(rows: Finding[]) {
  const cards=rows.map(f=>{
    const p=packet(f), buyer=f.test?.find(([key])=>/buyer|customer/i.test(key));
    const fact=p.sourceFacts[0];
    return '<article class="comparison"><button data-open="'+html(f.id)+'" type="button">'+html(f.name)+' ↗</button><dl>'+
      '<dt>Likely buyer</dt><dd>'+html(buyer?.[1] || 'Unverified')+'</dd><dt>Best available evidence</dt><dd>'+html(fact?.statement || 'Unverified')+'</dd>'+
      '<dt>Biggest unknown</dt><dd>'+html(p.unknown)+'</dd><dt>Cheapest next test</dt><dd>'+html(p.nextTest)+'</dd></dl></article>';
  }).join('');
  return '<section class="comparison-page"><h1>Compare shortlist</h1><p>Compare the evidence, buyer access and time to a measurable paid test.</p>'+cards+'</section>';
}
function sourceDrawer(rows: Finding[]) {
  const groups=new Map<string,string>();
  for (const f of rows) {
    const value=metadata(f);
    for (const key of scanFilingKeys[value.scanId] || []) groups.set(sources[key][1],sources[key][0]);
    if(clipFor(f)) for(const fact of packet(f).sourceFacts)groups.set(fact.url,fact.label);
  }
  return '<strong>Source filings</strong>'+([...groups].map(([url,label])=>releaseLink(label,url)).join('') || '<p>No filings in this view.</p>');
}
function render() {
  if (state.scan==='manual'&&!state.clips.length)state.scan='all';
  if (state.view==='compare'&&state.saved.length<2)state.view='saved';
  const rows=listForView();
  if (rows.length && !rows.some(f=>f.id===state.id))state.id=rows[0].id;
  const f=rows.find(f=>f.id===state.id);
  const view=state.view, reading=view==='review'||view==='saved';
  get('inbox-count').textContent=String(allFindings().length);
  get('count').textContent=String(state.saved.length);
  root.querySelectorAll<HTMLElement>('nav [data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view || b.dataset.view==='saved'&&view==='compare')));
  get('scan').innerHTML=Object.entries(knownScans).filter(([key])=>key!=='manual'||state.clips.length).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('');
  get('scan').value=state.scan;
  get('queue-title').textContent=(view==='saved'||view==='compare')?'Shortlist':'Inbox';
  get('queue-count').textContent=String(rows.length);
  get('list').innerHTML=rows.map(x=>{
    const m=metadata(x);
    return '<button type="button" class="pick" data-id="'+html(x.id)+'" aria-pressed="'+(state.id===x.id&&reading)+'"><span class="avatar" aria-hidden="true">'+html(m.initials)+'</span><span><strong>'+html(x.name)+'</strong><span class="summary">'+html(m.code)+' · '+html(x.meta.split(' · ')[0])+'</span></span><span class="dot '+html(x.tone||'resolved')+'" aria-label="'+html(x.tag)+'"></span></button>';
  }).join('');
  get('picker').parentElement!.hidden=!rows.length;
  get('picker').innerHTML=rows.map(x=>'<option value="'+html(x.id)+'">'+html(x.name)+'</option>').join('');
  get('picker').value=state.id;
  get('compare').hidden=state.saved.length<2 || view!=='saved'&&view!=='compare';
  get('crumb').textContent=reading&&f?metadata(f).scanLabel:'Filing desk';
  get('number').textContent=reading&&f?metadata(f).code:routeNames[view];
  get('sources').hidden=!state.sources;
  get('source-toggle').setAttribute('aria-expanded',String(state.sources));
  get('undo').hidden=!removed;
  get('sources').innerHTML=state.sources?sourceDrawer(rows):'';
  get('intake').hidden=view!=='intake';
  get('detail').hidden=view==='intake';
  if (view==='intake') return;
  if (view==='compare') {get('detail').innerHTML=compareHTML(rows);return;}
  if(!f) {
    get('detail').innerHTML='<section class="zero"><h1>Your shortlist is empty</h1><p>Star a finding to keep it here.</p><button type="button" data-view="review">Review findings</button></section>';
    return;
  }
  get('detail').innerHTML=briefOpen?findingActions(f)+briefUI():record(f);
  if(briefOpen) get('output').value=candidateText(f);
}
function update(label: string, focus?: string) {
  render();
  if(focus)root.querySelector<HTMLElement>(focus)?.focus({preventScroll:focus!=='#fi-more' && focus!=='[data-copy]'});
  get('status').textContent=label;
  persist();
}
function openFinding(id?: string) {
  const f=allFindings().find(item=>item.id===id);
  if(!f)return;
  if(state.view==='compare') state.view='saved';
  if(state.view==='intake') state.view='review';
  if(state.view==='review' && state.scan!=='all' && state.scan!==metadata(f).scanId)state.scan=metadata(f).scanId;
  state.id=f.id;state.section='evidence';briefOpen=false;catalogQuery='';
  update('Selected '+f.name);
}
function showResults() {
  const panel=get('results'), message=get('url-error');
  const url=get('intake').querySelector<HTMLInputElement>('[data-intake-form] input[name="url"]')!;
  if (intakeResult?.error !== undefined && intakeResult.field==='url') {
    panel.removeAttribute('role');
    panel.textContent='';
    url.setAttribute('aria-invalid','true');
    url.setAttribute('aria-describedby',message.id);
    message.hidden=false;
    message.textContent='SEC filing URL error: '+intakeResult.error;
    return;
  }
  url.removeAttribute('aria-invalid');
  url.removeAttribute('aria-describedby');
  message.hidden=true;
  message.textContent='';
  if (intakeResult?.error) { panel.textContent=intakeResult.error;panel.setAttribute('role','alert');return; }
  panel.removeAttribute('role');
  panel.innerHTML=intakeResult?intakeResultsHTML(intakeResult,state.clips):'';
  const candidates = intakeResult?.candidates ?? [];
  const known: Record<string, Record<string, string>> = {COCO:{'Retail promotions':'promos','Freight and shipping':'freight','Retail distribution':'region','Claims and refunds':'tariff'},MSM:{'Purchasing and invoices':'price-drift'}};
  panel.querySelectorAll('.intake-candidate').forEach((card,i)=>{
    const clip=candidates[i];
    const match=known[clip.ticker]?.[intakeFinding(clip).name];
    const example=findings.find(item=>item.id===match);
    if(!example)return;
    const link=document.createElement('button');
    link.type='button';link.className='intake-inline';link.dataset.open=example.id;link.textContent='Compare existing finding · '+example.name;
    card.append(document.createElement('br'),link);
  });
}
root.addEventListener('click',event=>{
  if (!(event.target instanceof Element)) return;
  const b=event.target.closest('button');
  if(!b)return;
  const form=b.closest<HTMLFormElement>('[data-intake-form]');
  if(form && (b.type==='submit'||b.hasAttribute('data-run-scan'))) {
    event.preventDefault();runPastedScan(form);
  } else if(b.dataset.view) {
    state.view=b.dataset.view;
    if(state.view==='compare'&&state.saved.length<2) state.view='saved';
    briefOpen=false;catalogQuery='';
    update('Showing '+routeNames[state.view],'nav [data-view="'+state.view+'"]');
  } else if (b.dataset.id || b.dataset.open || b.dataset.openClip) {
    openFinding(b.dataset.id||b.dataset.open||b.dataset.openClip);
    if(b.dataset.id)root.querySelector<HTMLElement>('[data-id="'+state.id+'"]')?.focus({preventScroll:true});
  } else if(b.dataset.section) {
    state.section=b.dataset.section;briefOpen=false;catalogQuery='';
    update(sections[state.section],'[data-section="'+state.section+'"]');
  } else if(b.id==='fi-save') {
    const had=state.saved.includes(state.id);
    state.saved=had?state.saved.filter(id=>id!==state.id):[...state.saved,state.id];
    if(state.view==='saved' && had)briefOpen=false;
    update(had?'Removed from shortlist':'Added to shortlist',had&&state.view==='saved'?'nav [data-view="saved"]':'#fi-save');
  } else if(b.id==='fi-source-toggle') {
    state.sources=!state.sources;update(state.sources?'Showing source filings':'Closed source filings');
  } else if(b.id==='fi-compare') {
    state.view='compare';briefOpen=false;update('Comparing shortlisted findings','#fi-compare');
  } else if(b.id==='fi-brief') {
    briefOpen=true;update('Research brief ready','[data-copy]');
  } else if(b.hasAttribute('data-return')) {
    briefOpen=false;update('Back to finding','#fi-more');
  } else if(b.hasAttribute('data-copy')) {copyBrief();}
  else if(b.hasAttribute('data-download') && get('output')) {
    const a=document.createElement('a');const url=URL.createObjectURL(new Blob([get('output').value],{type:'text/markdown;charset=utf-8'}));
    a.href=url;a.download=state.id+'-research-brief.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  } else if(b.hasAttribute('data-link-index')) {
    const chosen=filingCatalog[Number(b.dataset.linkIndex)];
    if(chosen){state.linked[state.id]=chosen.path;update('Linked '+chosen.title+' to this finding.','[data-unlink]');}
  } else if(b.hasAttribute('data-unlink')) {
    delete state.linked[state.id];update('Removed catalog link.','[data-catalog-search]');
  }
  else if(b.hasAttribute('data-remove')) {
    const clip=state.clips.find(c=>c.id===state.id);
    if(!clip)return;
    removed={clip,saved:state.saved.includes(clip.id),review:state.reviews[clip.id],owner:state.ownership.byFinding[clip.id],linked:state.linked[clip.id],verified:state.verified.includes(clip.id)};
    state.clips=state.clips.filter(c=>c.id!==clip.id);
    state.saved=state.saved.filter(id=>id!==clip.id);
    delete state.reviews[clip.id];delete state.ownership.byFinding[clip.id];delete state.linked[clip.id];state.verified=state.verified.filter(id=>id!==clip.id);
    state.section='evidence';briefOpen=false;
    update('Excerpt removed. Undo available.','[data-undo]');showResults();
  } else if(b.hasAttribute('data-undo') && removed) {
    const prior=removed;
    const check=intakeKeep(prior.clip,state.clips);
    if(check.error !== undefined){get('status').textContent=check.error;return;}
    state.clips=check.clips;
    if(prior.saved&&!state.saved.includes(prior.clip.id))state.saved.push(prior.clip.id);
    if(prior.review)state.reviews[prior.clip.id]=prior.review;
    if(prior.linked)state.linked[prior.clip.id]=prior.linked;
    if(prior.verified&&!state.verified.includes(prior.clip.id))state.verified.push(prior.clip.id);
    if(prior.owner)state.ownership.byFinding[prior.clip.id]=prior.owner;
    removed=null;state.view='review';openFinding(prior.clip.id);showResults();
  }
  else if(b.hasAttribute('data-import-index')) {scanImported(Number(b.dataset.importIndex));}
  else if(b.hasAttribute('data-keep-clip')) {
    const candidate=intakeResult?.candidates?.[Number(b.dataset.keepClip)];
    if(!candidate)return;
    const kept=retainExcerpt(candidate);
    showResults();get('intake-feedback').textContent=kept;
  }
});
function retainExcerpt(candidate: Clip) {
  const result=intakeKeep(candidate,state.clips);
  if(result.error !== undefined)return result.error;
  if(result.existing)return 'Already in your inbox.';
  const prior=state.clips;state.clips=result.clips;
  if(!fitsState()) {state.clips=prior;return 'This workspace has reached its storage limit. Export a brief and remove an excerpt to make room.';}
  update('Finding added to inbox.');
  return 'Added to your inbox.';
}
root.addEventListener('change',event=>{
  const el=event.target;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) return;
  if(ownerChange({target:el},state)) {persist();return;}
  if(el instanceof HTMLInputElement && el.id==='fi-bundle'){loadBundle(el.files?.[0]);}
  else if(el.id==='fi-picker') {openFinding(el.value);}
  else if(el instanceof HTMLInputElement && el.id==='fi-verified') {
    state.verified=state.verified.filter(id=>id!==state.id);
    if(el.checked)state.verified.push(state.id);
    persist();get('status').textContent=el.checked?'Filing marked checked.':'Filing check cleared.';
  }
  else if(el.id==='fi-disposition' && Object.hasOwn(reviews,el.value)) {
    state.reviews[state.id]=el.value;persist();get('status').textContent='Saved your desk review.';
  } else if(el.id==='fi-scan' && Object.hasOwn(knownScans,el.value)) {
    state.scan=el.value;state.view='review';briefOpen=false;state.section='evidence';catalogQuery='';update('Showing '+knownScans[state.scan],'#fi-scan');
  }
});
root.addEventListener('input',event=>{
  if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) return;
  if(event.target.matches('[data-catalog-search]')) {catalogQuery=event.target.value;catalogSearch(root,catalogQuery);}
  if(event.target.closest<HTMLFormElement>('[data-intake-form]') && intakeResult) {
    intakeResult=null;showResults();get('intake-feedback').textContent='';
  }
});
function runPastedScan(form: HTMLFormElement) {
  if(!form.reportValidity())return;
  intakeResult=intakeSubmit(form,state.clips);
  get('intake-feedback').textContent='';showResults();
  if (intakeResult.error !== undefined) {
    get('status').textContent='';
    if (intakeResult.field==='url') {
      const url=form.querySelector<HTMLInputElement>('input[name="url"]')!;
      url.focus({preventScroll:true});
      url.scrollIntoView({block:'center',inline:'nearest'});
    }
    return;
  }
  get('status').textContent=intakeResult.candidates.length+' candidate passages found.';
}
root.addEventListener('submit',event=>{
  if(!(event.target instanceof HTMLFormElement) || !event.target.matches('[data-intake-form]'))return;
  event.preventDefault();runPastedScan(event.target);
});
root.addEventListener('keydown',event=>{
  if (!(event.target instanceof Element)) return;
  const form=event.target.closest<HTMLFormElement>('[data-intake-form]');
  if(form && event.key==='Enter' && !event.isComposing && event.target.matches('input:not([type=file])')){
    event.preventDefault();runPastedScan(form);
  }
});
get('intake').innerHTML=intakeFormHTML()+importBox()+'<p class="feedback" id="fi-intake-feedback" aria-live="polite"></p><div id="fi-results"></div>';
window.addEventListener('openai:set_globals',event=>{
  if(!event.detail?.globals?.widgetState)return;
  const incoming=event.detail.globals.widgetState;
  if(JSON.stringify(incoming.privateContent)===JSON.stringify(snapshot().privateContent))return;
  restore(incoming);render();showResults();
});
restore(window.openai?.widgetState);
render();

let importedSources: Filing[] = [];
let importSequence = 0;
async function loadBundle(file?: File) {
  const sequence=++importSequence;
  const list=get('import-list');
  importedSources=[];
  list.textContent='';intakeResult=null;showResults();
  get('intake-feedback').textContent='';
  if(!file)return;
  if(file.size>16*1024*1024){list.textContent='The file exceeds the 16 MiB bundle limit.';return;}
  try {
    const data = parseBundle(await file.text());
    if (sequence !== importSequence) return;
    if (data.error !== undefined) { list.textContent = data.error; return; }
    importedSources = data.filings;
    const { notices } = data;
    list.innerHTML='<p>'+importedSources.length+' filing'+(importedSources.length===1?'':'s')+' available.</p>'+
      importedSources.map((d,i)=>'<div class="import-item"><span>'+html(d.ticker)+' · '+html(d.form)+' · '+html(d.period)+'</span><button class="import-action" data-import-index="'+i+'" type="button">Scan filing</button></div>').join('')+
      (notices.length?'<p>'+notices.map(html).join('<br>')+'</p>':'');
  } catch {
    if(sequence===importSequence)list.textContent='This file could not be read as a filing source bundle.';
  }
}
function scanImported(index: number) {
  const doc=importedSources[index];if(!doc)return;
  const fields={ticker:doc.ticker,company:doc.company,period:doc.period,url:doc.url,section:doc.form+' narrative',text:doc.text,origin:'bundle',filed:doc.filed,form:doc.form};
  intakeResult=intakeDocument(fields,state.clips);
  showResults();
  const message=intakeResult.error ?? ('Scanned '+doc.ticker+' '+doc.form+' for '+doc.period+'. '+intakeResult.candidates.length+' candidate passages shown.');
  get('intake-feedback').textContent=message;get('status').textContent=message;
  get('intake-feedback').scrollIntoView?.({block:'nearest'});
}
