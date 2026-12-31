import {createElement as h, type ReactNode} from 'react';
import type { Finding, Packet } from './filing.ts';

type SourceFields = { origin?: 'bundle'; form?: string; filed?: string };
export type Clip = SourceFields & {
  id: string;
  ticker: string;
  company: string;
  section: string;
  period: string;
  url: string;
  quote: string;
};
type Fields = Record<string, unknown>;
export type ScanResult = {
  candidates: Clip[];
  reviewed: number;
  qualifying: number;
  repeated: number;
  overlong: number;
  skippedBlocks: number;
  error?: never;
} | { error: string; field?: 'url'; candidates?: never };

// Local triage of user-supplied public filing text. No network calls.
const intakeLimits = { text: 24000, documentText: 200000, passage: 650, preview: 5, documentPreview: 20, records: 6, bytes: 6500 };
const intakeWorkflows = [
  {topic:'Retail promotions', nouns:/\b(?:trade promotion|retail(?:er)? promotion|promotional allowance|promotion(?:s|al)?|trade spend|retail(?:er)? deductions?)\b/i,
    actions:/\b(?:accru(?:e[ds]?|ing)|estimat(?:e[ds]?|ing)|match(?:ed|es)?|reconcil(?:e[ds]?|ing)|review(?:ed|s)?|deduct(?:ed|s)?|disput(?:e[ds]?|ing)|invoic(?:e[ds]?|ing))\b/i,
    owner:'a controller or trade promotions manager',artifact:'a promotion agreement, the related ledger entry and later retailer deductions'},
  {topic:'Freight and shipping', nouns:/\b(?:freight|logistics|carrier invoices?|shipping|shipments?|transportation costs?|liftgate|surcharges?)\b/i,
    actions:/\b(?:increas(?:e[ds]?|ing)|decreas(?:e[ds]?|ing)|rose|grew|fell|offset|paid|incurr?ed|bill(?:s|ed)?|reconcil(?:e[ds]?|ing)|audit(?:s|ed)?|adjust(?:s|ed)?|ship(?:ped|s)|deliver(?:s|ed)?|compar(?:e[ds]?|ing))\b/i,
    owner:'a logistics manager',artifact:'a shipment record, agreed carrier rate and invoice for the same lane'},
  {topic:'Retail distribution', nouns:/\b(?:private.label|retail regions?|distribution rights?|supply regions?|retailers?|distributors?)\b/i,
    actions:/\b(?:lost|remov(?:e[ds]?|ing)|reassign(?:ed|s)?|cancel(?:led|ed|s)?|resum(?:e[ds]?|ing)|request(?:ed|s)?|return(?:ed|s)?|discontinu(?:e[ds]?|ing))\b/i,
    owner:'a commercial planner',artifact:'a dated customer notice, forecast and open supply commitment for one change'},
  {topic:'Claims and refunds', nouns:/\b(?:refunds?|claims?|tariffs?|duties|warrant(?:y|ies)|rebates?)\b/i,
    actions:/\b(?:receiv(?:e[ds]?|ing)|submit(?:ted|s)?|paid|pay(?:s)?|fil(?:e[ds]?|ing)|resolv(?:e[ds]?|ing)|settl(?:e[ds]?|ing)|den(?:y|ies|ied)|approv(?:e[ds]?|ing)|reject(?:ed|s)?|process(?:es|ed)?|recover(?:ed|s)?|increas(?:e[ds]?|ing))\b/i,
    owner:'the finance or claims lead',artifact:'a claim, its dated response and evidence of any work still open'},
  {topic:'Purchasing and invoices', nouns:/\b(?:purchase orders?|purchas(?:es|ing)|procurement|suppliers?|invoices?|accounts payable|contract prices?|vendor statements?)\b/i,
    actions:/\b(?:fragment(?:ed|ation)|duplicat(?:e[ds]?|ion)|match(?:ed|es)?|reconcil(?:e[ds]?|ing)|appr(?:ove[ds]?|oving)|adjust(?:s|ed)?|process(?:es|ed)?|compar(?:e[ds]?|ing)|consolidat(?:e[ds]?|ing)|negotiat(?:e[ds]?|ing)|purchased|ordered|increas(?:e[ds]?|ing)|reduc(?:e[ds]?|ing)|paid|bought)\b/i,
    owner:'a purchasing manager or controller',artifact:'the purchase order, supplier invoice and contracted terms for one item'},
  {topic:'Inventory and fulfillment', nouns:/\b(?:inventor(?:y|ies)|stockouts?|backorders?|warehouses?|fulfill?ment|returns?|orders?)\b/i,
    actions:/\b(?:wrote off|wr[io]te.downs?|reduc(?:e[ds]?|ing)|increas(?:e[ds]?|ing)|discard(?:s|ed)?|replenish(?:ed|es)?|reserv(?:e[ds]?|ing)|reconcil(?:e[ds]?|ing)|delay(?:s|ed)?|cancel(?:led|ed|s)?|process(?:es|ed)?|record(?:s|ed)?|rework(?:s|ed)?|adjust(?:s|ed)?|grew|fell)\b/i,
    owner:'an operations or inventory lead',artifact:'a SKU-level movement, count adjustment or order record for a dated incident'},
  {topic:'Reconciliation and controls', nouns:/\b(?:ledger|accounts receivable|balances?|reconciliation|exceptions?|financial close|receivables?)\b/i,
    actions:/\b(?:reconcil(?:e[ds]?|ing)|correct(?:s|ed)?|adjust(?:s|ed)?|match(?:ed|es)?|review(?:ed|s)?|wrote off|record(?:ed|s)?|investigat(?:e[ds]?|ing))\b/i,
    owner:'a controller',artifact:'one exception, the underlying transaction and how it was resolved'}
];
const intakeSpeculative = /\b(?:may|might|could|would|will|if|expects?|expected to|anticipate[ds]?|intends?|plans? to|potential(?:ly)?|risks? (?:of|that|associated)|is subject to|forward.looking|can result in)\b/i;
const intakeObserved = /\b(?:we|our|the company|customers?|suppliers?|retailers?|distributors?|management|auditor|accounts?|during|in (?:19|20)\d{2})\b|\b\d+(?:\.\d+)?\s*%|[$€£]\s*\d|\b(?:received|reported|reconciled|incurred|submitted|rose|fell|grew|was|were|had|paid|lost|resulted|resolved|recorded|reduced|increased|decreased|compared|processed|issued|discarded|changed|identified|tested|due to)\b/i;
function intakeAssessment(passage: string) {
  // Keep actual clauses even when a later clause describes a future risk.
  const clauses = passage.split(/;|(?:,\s*|\s+)(?:but|although|however|whereas|and (?=(?:we |the company )?(?:may|might|could|will|expect)))\s+/i);
  for (const clause of clauses) {
    if (intakeSpeculative.test(clause) || !intakeObserved.test(clause)) continue;
    for (const workflow of intakeWorkflows) {
      if (!workflow.nouns.test(clause)) continue;
      // A dated multi-year expense disclosure is an observation even without a verb such as “increased”.
      // The quoted figures retain their original wording. They do not establish an error or avoidable spend.
      const datedExpense = workflow.topic==='Freight and shipping' &&
        /\b(?:costs?|expenses?)\s+(?:were|was|total(?:ed|led)|amounted to)\s+(?:[$€£]|USD\s*)\s*\d/i.test(clause) &&
        (clause.match(/(?:[$€£]|USD\s*)\s*\d[\d,.]*/gi)||[]).length>=2 &&
        new Set(clause.match(/\b(?:19|20)\d{2}\b/g)||[]).size>=2;
      if (datedExpense) return {workflow,score:3};
      if (workflow.actions.test(clause)) {
        const measured = /[$€£]\s*\d|\b\d+(?:[,.]\d+)?(?:\s*%|\s+(?:million|billion|days|hours|shipments|units)\b)/i.test(clause);
        return {workflow, score:measured ? 2 : 1};
      }
    }
  }
  return null;
}
export function intakeSECLink(input: unknown) {
  if (typeof input !== 'string' || input.length > 600 || /[\\\u0000-\u0020]/.test(input.trim())) return null;
  let url;
  try {url = new URL(input.trim());} catch {return null;}
  if (url.protocol !== 'https:' || !['sec.gov','www.sec.gov'].includes(url.hostname) || url.username || url.password || url.port) return null;
  let path = url.pathname;
  if (/^\/(?:ix\/?|ixviewer\/doc\/action|ixviewer\/ix\.html)$/i.test(path)) {
    path = url.searchParams.get('doc') || '';
    if (!path.startsWith('/Archives/') || path.includes('\\')) return null;
  }
  const document = /^\/Archives\/edgar\/data\/(\d{1,10})\/(\d{18})\/([a-z\d][a-z\d_.-]{0,160}\.(?:html?|txt))$/i.exec(path);
  const submission = /^\/Archives\/edgar\/data\/(\d{1,10})\/(\d{10}-\d{2}-\d{6})\.txt$/i.exec(path);
  if (!document && !submission) return null;
  if (document && /-index\.html?$/i.test(document[3])) return null;
  const match = document || submission!;
  const cik = match[1].replace(/^0+(?=\d)/,'');
  const digits = match[2].replace(/-/g,'');
  const accession = digits.slice(0,10)+'-'+digits.slice(10,12)+'-'+digits.slice(12);
  const base = 'https://www.sec.gov/Archives/edgar/data/'+cik+'/';
  return {cik, accession, url:document ? base+digits+'/'+document[3] : base+accession+'.txt'};
}
export function intakePeriod(input: unknown) {
  if (typeof input !== 'string') return '';
  const text = input.trim().toUpperCase();
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (date) {
    const parsed = new Date(text+'T00:00:00Z');
    return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0,10)===text ? text : '';
  }
  const year = /^(?:FY\s*)?((?:19|20)\d{2})$/.exec(text);
  if (year) return 'FY '+year[1];
  const quarter = /^Q([1-4])[ -]*((?:19|20)\d{2})$/.exec(text);
  if (quarter) return 'Q'+quarter[1]+' '+quarter[2];
  const reverseQuarter = /^((?:19|20)\d{2})[ -]*Q([1-4])$/.exec(text);
  return reverseQuarter ? 'Q'+reverseQuarter[2]+' '+reverseQuarter[1] : '';
}
function intakeTextKey(passage: string) {
  return passage.trim().replace(/\s+/g, ' ').toLowerCase();
}
function intakeIdentity(doc: {cik: string; accession: string}, quote: string) {
  const key = doc.cik + '/' + doc.accession + '\n' + intakeTextKey(quote);
  // Two 32-bit accumulators keep stable IDs compact. Equality also checks the actual filing and passage.
  let first = 2166136261, second = 5381;
  for (let i = 0; i < key.length; i++) {
    const unit = key.charCodeAt(i);
    first = Math.imul(first ^ unit, 16777619);
    second = (Math.imul(second, 33) ^ unit) >>> 0;
  }
  return 'clip-' + (first >>> 0).toString(36) + '-' + second.toString(36);
}
function intakePlain(value: unknown, limit: number) {
  return typeof value === 'string' && value.length <= limit && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : null;
}
function intakeSourceFields(value: Fields, bundle: boolean): SourceFields {
  if (!bundle) return {};
  const fields: SourceFields = {origin:'bundle'};
  const form = intakePlain(value.form,12)?.toUpperCase();
  const filed = intakePeriod(value.filed);
  if (form && /^(?:10-K|10-Q|8-K|20-F|40-F|6-K)(?:\/A)?$/.test(form)) fields.form=form;
  if (filed && /^\d{4}-\d{2}-\d{2}$/.test(filed)) fields.filed=filed;
  return fields;
}
function intakeNormalize(value: Fields): Clip | null {
  if (!value || typeof value !== 'object') return null;
  const ticker = intakePlain(value.ticker,12)?.toUpperCase();
  const company = intakePlain(value.company ?? '',90);
  const section = intakePlain(value.section ?? '',120);
  const period = intakePeriod(value.period);
  const doc = intakeSECLink(value.url);
  if (!ticker || !/^[A-Z0-9]+(?:[.-][A-Z0-9]+)?$/.test(ticker) || company===null || section===null || !period || !doc) return null;
  if (typeof value.quote !== 'string' || value.quote.length>intakeLimits.passage || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value.quote)) return null;
  const quote = value.quote.trim();
  if (quote.length < 30 || quote.length > intakeLimits.passage || !intakeAssessment(quote)) return null;
  return {id:intakeIdentity(doc, quote), ticker, company, period, url:doc.url, section, quote,...intakeSourceFields(value,value.origin==='bundle')};
}
function intakeSamePassage(a: Clip, b: Clip) {
  const aDoc = intakeSECLink(a.url), bDoc = intakeSECLink(b.url);
  return !!aDoc && !!bDoc && aDoc.cik===bDoc.cik && aDoc.accession===bDoc.accession && intakeTextKey(a.quote)===intakeTextKey(b.quote);
}
function intakeRelated(candidate: Clip, clips: Clip[]) {
  const doc = intakeSECLink(candidate.url);
  const topic = intakeAssessment(candidate.quote)?.workflow.topic;
  if (!doc || !topic) return [];
  return clips.filter(clip => !intakeSamePassage(clip,candidate) && intakeSECLink(clip.url)?.cik===doc.cik && intakeAssessment(clip.quote)?.workflow.topic===topic);
}
export function intakeKeep(candidate: Fields, clips: Clip[]) {
  const clip = intakeNormalize(candidate);
  if (!clip || (candidate.id && candidate.id !== clip.id)) return {error:'This excerpt is invalid. Preview the public passage again.'};
  if (!Array.isArray(clips)) return {error:'The saved excerpt list could not be read.'};
  const existing = clips.find(entry => intakeSamePassage(entry,clip));
  if (existing) return {clips,id:existing.id,existing:true};
  if (clips.some(entry => entry.id === clip.id)) return {error:'These excerpts share an identifier but have different text. Keep them separate outside this preview.'};
  if (clips.length >= intakeLimits.records) return {error:'Six excerpts are already retained. Remove a saved excerpt before keeping another.'};
  const next = [...clips,clip];
  if (new TextEncoder().encode(JSON.stringify(next)).length > intakeLimits.bytes) {
    return {error:'The saved excerpts reached the local size limit. Try a shorter source passage or remove a saved excerpt.'};
  }
  return {clips:next,id:clip.id,existing:false};
}
export function intakeRestoreInfo(raw: unknown) {
  let clips: Clip[] = [], dropped = 0;
  if (!Array.isArray(raw)) return {clips,dropped:raw == null ? 0 : 1};
  const maxRead = 30;
  for (const value of raw.slice(0,maxRead)) {
    const kept = intakeKeep(value,clips);
    if ('error' in kept || kept.existing) dropped++;
    else clips=kept.clips;
  }
  return {clips,dropped:dropped+Math.max(0,raw.length-maxRead)};
}
export function intakeRestore(raw: unknown) {return intakeRestoreInfo(raw).clips;}
// Split oversized paragraphs at sentence boundaries. A single unsplittable run is omitted and counted.
function* intakeChunks(text: string, coverage: {skippedBlocks: number}) {
  const windowSize = 12000;
  for (const block of text.split(/\r?\n[ \t]*\r?\n/)) {
    if (block.length<=windowSize) {if (block.trim()) yield block;continue;}
    let start = 0, priorEnd = 0;
    const terminals = /[.!?][”"’')\]]*(?=\s|$)|$/g;
    for (const match of block.matchAll(terminals)) {
      const end = match.index+match[0].length;
      if (end===priorEnd) continue;
      if (end-start>windowSize) {
        if (priorEnd>start) yield block.slice(start,priorEnd);
        start=priorEnd;
        if (end-start>windowSize) {coverage.skippedBlocks++;start=end;}
      }
      priorEnd=end;
    }
    if (priorEnd>start) yield block.slice(start,priorEnd);
  }
}
export function IntakeForm({draft = {}, error}: {draft?: Fields; error?: string}) {
  const field = (name: string, label: string, placeholder: string, maxLength: number, required=false, type='text') =>
    h('label',null,label,h('input',{name,type,maxLength,placeholder,required,defaultValue:String(draft[name] ?? ''),
      'aria-invalid':name==='url' && error ? true : undefined, 'aria-describedby':name==='url' && error ? 'fi-url-error' : undefined}));
  return h('div',{className:'fd-intake'},
    h('h2',null,'Review a filing excerpt'),
    h('p',{className:'intake-note'},'Paste a public SEC passage. The scanner checks your text locally. Open the filing to verify the source.'),
    h('form',{'data-intake-form':''},
      h('div',{className:'intake-fields'},
        field('ticker','Ticker','COCO',12,true),field('period','Reporting period','2025-12-31 or Q4 2025',24,true),
        field('company','Issuer name (optional)','Company name',90),field('section','Filing section (optional)','Note 2, accrued expenses',120)),
      field('url','SEC filing URL','https://www.sec.gov/Archives/edgar/data/…',600,true,'url'),
      h('p',{id:'fi-url-error',className:'intake-error',role:'alert',hidden:!error},error && 'SEC filing URL error: '+error),
      h('label',null,'Exact public filing text',h('textarea',{name:'text',rows:6,maxLength:intakeLimits.text,required:true,
        placeholder:'Paste the paragraph containing the operating issue.',defaultValue:String(draft.text ?? '')})),
      h('p',{className:'intake-note'},'Up to 24,000 characters per review. Keep up to six short excerpts.'),
      h('button',{className:'intake-primary',type:'submit'},'Find operating passages')),
    h('div',{'data-intake-output':''}));
}
export function intakeSubmit(form: {elements: {namedItem(name: string): Element | {value: string} | null}}, clips: Clip[] = []) {
  const fields: Fields = {};
  for (const name of ['ticker','period','company','section','url','text']) {
    const field = form.elements.namedItem(name);
    if (field && 'value' in field) fields[name] = field.value;
  }
  return intakeScanFields(fields,clips);
}
export function intakeScanFields(fields: Fields, clips: Clip[] = [], options: {document?: boolean} = {}) {
  return intakeAnalyze(fields, options.document===true ? intakeLimits.documentText : intakeLimits.text,
    options.document===true ? intakeLimits.documentPreview : intakeLimits.preview,false);
}
export function intakeDocument(fields: Fields, clips: Clip[] = []) {
  return intakeAnalyze(fields,1000000,intakeLimits.documentPreview,true);
}
function intakeAnalyze(fields: Fields, maxCharacters: number, previewCount: number, bundle: boolean): ScanResult {
  const value = (name: string) => typeof fields?.[name]==='string' ? fields[name].trim() : '';
  const ticker = intakePlain(value('ticker'),12)?.toUpperCase();
  if (!ticker || !/^[A-Z0-9]+(?:[.-][A-Z0-9]+)?$/.test(ticker)) return {error:'Enter a ticker using up to 12 letters, numbers, a period or a hyphen.'};
  const company = intakePlain(value('company'),90), section = intakePlain(value('section'),120);
  if (company===null || section===null) return {error:'Shorten the issuer name or section and remove control characters.'};
  const period = intakePeriod(value('period'));
  if (!period) return {error:'Enter a reporting period, such as 2025-12-31, FY 2025 or Q4 2025.'};
  const doc = intakeSECLink(value('url'));
  if (!doc) return {error:'Use an HTTPS sec.gov EDGAR filing document link. An EDGAR inline viewer link also works.',...(bundle ? {} : {field:'url' as const})};
  const text = value('text');
  // JS strings use UTF-16 code units. Count code points only when a bound could be crossed.
  let tooLong = text.length>2*maxCharacters;
  if (!tooLong && text.length>maxCharacters) {
    let chars=0;
    for (const _char of text) {if (++chars>maxCharacters) {tooLong=true;break;}}
  }
  if (text.length < 30 || tooLong) return {error:'Supply between 30 and '+maxCharacters.toLocaleString('en-US')+' characters of public filing text.'};
  const coverage = {skippedBlocks:0};
  const sourceFields = intakeSourceFields(fields,bundle);
  const segmenter = typeof Intl.Segmenter==='function' ? new Intl.Segmenter('en',{granularity:'sentence'}) : null;
  const scored = [], seen = new Set();
  let reviewed = 0, repeated = 0, overlong = 0;
  for (const block of intakeChunks(text,coverage)) {
    const segments = segmenter ? segmenter.segment(block) : block.split(/(?<=[.!?])\s+(?=[A-Z“"‘'(])/u);
    for (const entry of segments) {
      const quote = (typeof entry==='string' ? entry : entry.segment).trim();
      if (!quote) continue;
      reviewed++;
      const assessed = intakeAssessment(quote);
      if (!assessed) continue;
      if (quote.length > intakeLimits.passage) {overlong++;continue;}
      if (quote.length<30 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(quote)) continue;
      const normalized = intakeTextKey(quote);
      if (seen.has(normalized)) {repeated++;continue;}
      seen.add(normalized);
      const candidate={id:intakeIdentity(doc,quote),ticker,company,section,period,url:doc.url,quote,...sourceFields};
      scored.push({candidate,score:assessed.score});
    }
  }
  scored.sort((a,b)=>b.score-a.score);
  return {candidates:scored.slice(0,previewCount).map(row=>row.candidate),reviewed,qualifying:scored.length,repeated,overlong,skippedBlocks:coverage.skippedBlocks};
}
export function IntakeResults({result, clips = [], relatedFinding}: {
  result: ScanResult; clips?: Clip[]; relatedFinding?: (clip: Clip) => ReactNode;
}) {
  if (!result.candidates) return h('p',{className:'intake-error'},result.error);
  const candidates = result.candidates || [];
  const n = result.reviewed, total = result.qualifying || 0;
  const summary = n+' '+(n===1?'passage':'passages')+' checked · '+total+' '+(total===1?'candidate':'candidates');
  const notes = [];
  if (result.repeated) notes.push(result.repeated+' repeated '+(result.repeated===1?'passage was':'passages were')+' grouped in this text.');
  if (result.skippedBlocks) notes.push(result.skippedBlocks+' long '+(result.skippedBlocks===1?'block had':'blocks had')+' no usable sentence break within 12,000 characters and could not be checked. Review that text in the original filing.');
  if (result.overlong) notes.push(result.overlong+' matching '+(result.overlong===1?'passage exceeded':'passages exceeded')+' 650 characters. Paste a shorter exact excerpt to inspect it.');
  if (total>candidates.length) notes.push('Showing the first '+candidates.length+' ranked candidates. Paste a smaller section to inspect others.');
  if (!candidates.length) notes.push('No matching operating passage was identified. Try a paragraph describing a completed action, a recurring workflow or a measured cost. Boilerplate and unfamiliar workflows can be missed.');
  const cards = candidates.map((candidate,index)=>{
    const known = clips.find(clip=>intakeSamePassage(clip,candidate));
    const peers = intakeRelated(candidate,clips);
    const previewPeer = candidates.some((c,i)=>i<index && intakeRelated(candidate,[c]).length);
    return h('article',{className:'intake-candidate',key:index},
      h('h3',null,intakeAssessment(candidate.quote)!.workflow.topic),
      h('p',{className:'intake-info'},candidate.ticker+' · '+candidate.period),
      h('blockquote',null,candidate.quote),
      h('p',null,h('a',{href:candidate.url,rel:'noopener noreferrer',target:'_blank'},'Check SEC filing ↗')),
      peers.length ? h('p',{className:'intake-note'},'Same issuer and workflow as a saved excerpt. Compare events and reporting periods before counting them separately. ',
        h('button',{type:'button',className:'intake-inline','data-open-clip':peers[0].id},'Review '+peers[0].period)) :
        previewPeer && h('p',{className:'intake-note'},'An earlier candidate concerns the same workflow. Check whether both describe one event.'),
      known && h('p',{className:'intake-note'},'Same filing and passage already retained.'),
      known ? h('button',{type:'button','data-open-clip':known.id},'Open saved finding') :
        h('button',{type:'button','data-keep-clip':index},'Keep this excerpt'),
      relatedFinding?.(candidate));
  });
  return h('section',{className:'fd-intake intake-preview','aria-label':'Passage preview'},
    h('h2',null,'Review passages'),h('p',{className:'intake-info',role:'status'},summary),
    notes.map(note => h('p',{className:'intake-note',key:note},note)),cards);
}
export function intakeFinding(clip: Clip): Finding {
  const workflow = intakeAssessment(clip.quote)!.workflow;
  return {id:clip.id, name:workflow.topic, title:workflow.topic+' at '+(clip.company||clip.ticker),
    meta:'Filing intake · '+workflow.topic,tag:'Check source',tone:'check',
    lead:(clip.origin==='bundle'?'A passage from the loaded SEC source bundle mentions ':'A pasted filing passage mentions ')+workflow.topic.toLowerCase()+'. Verify the original section and period before evaluating a business idea.',
    evidence:[[clip.origin==='bundle'?'Exact source-bundle excerpt':'Exact pasted excerpt',clip.quote]],
    test:[['Possible buyer','Start with '+workflow.owner+'. Confirm who owned this step and could approve spending to improve it.'],
      ['First test','Ask for '+workflow.artifact+'. Walk through the most recent occurrence and time the current workaround.'],
      ['What would change the decision','Identify a repeatable, unresolved cost and verify permission to use the records. If the issue is closed or no buyer owns it, record why.']],
    fit:[['Ownership fit','Reachable buyers, achievable price, delivery effort and after-tax profitability remain unknown for this excerpt.']],
    related:''};
}
export function intakeMeta(clip: Clip) {
  return {scanId:'manual',scanLabel:'Your filings',company:clip.company||clip.ticker,ticker:clip.ticker,code:clip.ticker+'-'+clip.id.split('-')[1].slice(0,5).toUpperCase(),initials:clip.ticker.slice(0,2)};
}
export function intakePacket(clip: Clip): Packet {
  const doc = intakeSECLink(clip.url);
  const workflow = intakeAssessment(clip.quote)!.workflow;
  const bundle = clip.origin==='bundle';
  return {decision:'Verify the source and identify a buyer before advancing.',
    unknown:'Does this passage describe recurring unresolved work for an identifiable buyer with a budget?',
    nextTest:'Verify the excerpt against the linked filing. Ask '+workflow.owner+' to show '+workflow.artifact+' and the time or cost of the last occurrence.',
    stop:'Stop if the cited section does not support the interpretation, the issue is fully resolved or the current process already meets the buyer’s needs.',
    growth:'Buyer access, self-serve adoption, partner introductions and paid demand remain untested.',
    sourceFacts:[{label:clip.ticker+' · '+(clip.form||'SEC filing'),group:clip.company||clip.ticker,url:clip.url,period:(bundle?'Reporting period in source bundle: ':'User-supplied period: ')+clip.period,
      ...(bundle && clip.filed ? {filed:clip.filed} : {}),
      accession:doc!.accession,section:clip.section||'Section not supplied',statement:clip.quote,
      independence:(bundle?'Exact text from a loaded SEC source bundle. The browser did not independently verify the file.':'Exact text supplied by the reviewer. The browser did not fetch or verify the filing.')+' One source cannot establish independent buyer demand.'}]};
}
