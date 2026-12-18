type Amount = number | null | 'invalid';
type OwnerRecord = Record<keyof typeof ownerLimits, Amount> & {
  mode: 'buy' | 'build';
  goal: 'small' | 'large';
  remote: 'digital' | 'covered' | 'onsite' | 'unknown';
  legacy: boolean;
};
type Subject = { id: string };
type Ownership = { byFinding: Record<string, OwnerRecord> };
type OwnerInput = {
  dataset: DOMStringMap;
  checked?: boolean;
  validity?: Pick<ValidityState, 'badInput'>;
  value?: string;
  closest?: Element['closest'];
  setAttribute?: Element['setAttribute'];
};

const ownerDefaults: OwnerRecord = {mode:'build', goal:'large', revenue:null, costs:null, tax:null, remote:'unknown', share:null, legacy:false, people:null, legacyShare:null, maxShare:null};
const ownerLimits = {revenue:1e12, costs:1e12, tax:100, share:100, people:1e6, legacyShare:100, maxShare:100};
const ownerRemoteTasks: Record<string,string> = {
  promos:'Who can obtain retailer approvals and resolve close exceptions when the owner is away? Check paid coverage and a backup for month-end.',
  region:'Who handles an urgent retailer reassignment or stock transfer when the owner is away? Check who can visit the site and who covers an absence.',
  freight:'Who checks shipment records and handles an on-site dispute when the owner is away? Price the operator and backup.',
  tariff:'Who can retrieve broker records and handle an inspection when the owner is away? The disclosed refund is complete.'
};
const ownerCurrency = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2});
const ownerPercentage = new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
export function ownerNumber(raw: unknown, limit: number): Amount {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'number' && (typeof raw !== 'string' || !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw))) return 'invalid';
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > limit || (n>0 && n<0.01)) return 'invalid';
  const cents = n * 100;
  if (Math.abs(cents-Math.round(cents)) > 2 * Number.EPSILON * Math.max(1,cents)) return 'invalid';
  return n;
}
export function ownerRecord(raw: unknown) {
  const record = {...ownerDefaults};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return record;
  const fields = raw as Record<string, unknown>;
  record.mode = fields.mode === 'buy' ? 'buy' : 'build';
  record.goal = fields.goal === 'small' ? 'small' : 'large';
  record.remote = fields.remote === 'digital' || fields.remote === 'covered' || fields.remote === 'onsite' ? fields.remote : 'unknown';
  record.legacy = fields.legacy === true;
  for (const key of Object.keys(ownerLimits) as (keyof typeof ownerLimits)[]) record[key] = ownerNumber(fields[key],ownerLimits[key]);
  if (typeof record.people==='number' && (!Number.isInteger(record.people) || record.people<1)) record.people='invalid';
  return record;
}
function ownerValidId(id: unknown) {
  return typeof id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(id) && id !== 'constructor' && id !== 'prototype';
}
export function ownerRestore(raw?: unknown): Ownership {
  const byFinding: Ownership['byFinding'] = {};
  const rows = (raw as {byFinding?: Record<string, unknown>} | null)?.byFinding;
  if (rows && typeof rows === 'object' && !Array.isArray(rows)) {
    for (const id of Object.keys(rows).filter(ownerValidId).slice(0,24)) byFinding[id] = ownerRecord(rows[id]);
  }
  return {byFinding};
}
const ownerMoney = (n: number) => ownerCurrency.format(n);
const ownerPct = (n: number) => ownerPercentage.format(n) + '%';
const ownerHas = (n: Amount) => typeof n === 'number';
export function ownerNet(revenue: number, costs: number, tax: number) {
  const pretax = revenue - costs;
  return pretax - Math.max(0,pretax) * tax / 100;
}
export function ownerMarginText(net: number, revenue: number) {
  if (!revenue) return 'Margin is undefined at zero revenue.';
  const meets = net >= revenue * 0.20 - 2 * Number.EPSILON * Math.max(1,revenue);
  const margin = 100 * net / revenue;
  let value = ownerPct(margin);
  if (!meets && value === '20%') value = 'just below 20%';
  return value + ' net margin. ' + (meets?'Meets':'Misses') + ' the 20% after-tax floor in this scenario.';
}
export function ownerLines(f: Subject, model: OwnerRecord) {
  const {mode,goal,revenue,costs,tax,remote,share} = model;
  const large = goal === 'large';
  const goalName = large?'at least $10M':'under $2M';
  let revenueText = 'Enter annual revenue to test the '+goalName+' scenario.';
  if (ownerHas(revenue)) {
    const enough = large ? revenue >= 1e7 : revenue < 2e6;
    const result = enough ? 'inside' : 'outside';
    revenueText = ownerMoney(revenue)+' a year falls '+result+' the '+goalName+' revenue scenario.'+(revenue===0?' No sales modeled.':'');
  }
  const lines: [string,string][] = [['Revenue',revenueText]];
  if (ownerHas(revenue) && ownerHas(costs) && ownerHas(tax)) {
    const net = ownerNet(revenue,costs,tax);
    lines.push(['After-tax profit',ownerMoney(net)+' a year. '+ownerMarginText(net,revenue)]);
  } else {
    lines.push(['After-tax profit','Unknown until annual revenue, all-in costs and the effective tax rate are entered.']);
  }
  if (ownerHas(revenue) && revenue > 0 && ownerHas(tax) && tax < 100) {
    const ceiling = revenue * (1-0.20/(1-tax/100));
    lines.push(['Cost ceiling',ceiling < -Number.EPSILON * revenue * 2
      ? 'At this tax rate the 20% margin is unreachable, even with zero costs.'
      : ownerMoney(Math.max(0,ceiling))+' in annual pre-tax costs would leave a 20% after-tax margin.']);
  }
  const remoteStatus = {unknown:'Coverage unverified.',digital:'You marked all work deliverable remotely.',covered:'You marked paid coverage and backup available.',onsite:'You marked an owner visit as necessary.'};
  lines.push(['Remote operation',remoteStatus[remote]+' '+(Object.hasOwn(ownerRemoteTasks,f.id)?ownerRemoteTasks[f.id]:'Identify any on-site duties, a paid operator and a backup.')]);
  if (mode === 'build') {
    lines.push(['Customer dependency','One paying customer can support a build. Compare cancellation notice with payroll and other costs committed during that period.']);
  } else {
    let stress = 'Enter the largest customer group’s share and annual revenue to estimate sales at risk. Group payers under common control or a shared cancellation right.';
    if (ownerHas(revenue) && ownerHas(share)) {
      const lost = revenue * share / 100;
      stress = 'Losing the largest group would remove '+ownerMoney(lost)+' a year ('+ownerPct(share)+').';
      if (ownerHas(costs) && ownerHas(tax)) {
        const remaining = revenue-lost;
        const net = ownerNet(remaining,costs,tax);
        stress += ' With annual costs held fixed, '+ownerMoney(net)+' in after-tax profit would remain. '+ownerMarginText(net,remaining);
      } else {
        stress += ' Add all-in costs and tax to see earnings after losing the group.';
      }
    }
    lines.push(['Largest group lost',stress]);
  }
  if (model.legacy) {
    const people = ownerHas(model.people) ? model.people+' people. '+(model.people<=9?'Within':'Over')+' the optional nine-person limit.' : 'Enter the number of people needed, including the working owner and regular contractors.';
    lines.push(['Earlier staffing test',people]);
    if (mode==='build') {
      const {legacyShare, maxShare} = model;
      const shareSet = ownerHas(legacyShare);
      const limitSet = ownerHas(maxShare);
      let check = 'Enter the largest payer’s share and choose a maximum to run this optional build test.';
      if (shareSet && limitSet) check = ownerPct(legacyShare)+' from the largest paying group. '+(legacyShare<=maxShare?'Within':'Over')+' your '+ownerPct(maxShare)+' limit.';
      if (shareSet && !limitSet) check = ownerPct(legacyShare)+' from the largest paying group. Choose a maximum to compare.';
      if (!shareSet && limitSet) check = 'Your maximum is '+ownerPct(maxShare)+'. Enter the largest paying group’s actual or assumed share.';
      lines.push(['Earlier customer mix test',check]);
    }
  }
  return lines;
}
export function ownerSummary(f: Subject, options: Ownership | null) {
  const m = ownerRecord(options?.byFinding?.[f.id]);
  const amount = (n: Amount) => ownerHas(n)?ownerMoney(n):'unknown';
  const rate = (n: Amount) => ownerHas(n)?ownerPct(n):'unknown';
  const summary = [
    'Ownership scenario ('+(m.mode==='buy'?'buy':'build')+', '+(m.goal==='large'?'$10M+ annual revenue':'under $2M annual revenue')+'). These are assumptions about the proposed business.',
    '- Annual recognized revenue '+amount(m.revenue)+', all-in pre-tax costs '+amount(m.costs)+', effective tax '+rate(m.tax)+'. Costs include market owner and manager pay, operating expenses and interest. No tax credit is modeled on losses.'
  ];
  if (m.mode==='buy') summary.push('- Assumed largest paying group '+rate(m.share)+' of annual revenue. Group commonly controlled payers and jointly cancellable contracts.');
  if (m.legacy) summary.push('- Earlier search limits enabled for this scenario only. Staffing and customer diversification are optional tests.');
  for (const [label,body] of ownerLines(f,m)) summary.push('- '+label+' — '+body);
  return summary.join('\n');
}
function ownerChoices(key: string, label: string, choices: Record<string, string>, current: string) {
  const entries = Object.entries(choices).map(([value,text])=>'<option value="'+value+'"'+(value===current?' selected':'')+'>'+text+'</option>');
  return '<label class="owner-input"><span>'+label+'</span><select data-owner-field="'+key+'">'+entries.join('')+'</select></label>';
}
function ownerField(key: keyof typeof ownerLimits, label: string, value: Amount) {
  const max = ownerLimits[key];
  const count = key==='people';
  const err = count?'Enter a whole number from 1 to 1,000,000.':max===100?'Enter 0–100, with up to two decimals.':'Enter $0–$1 trillion, with up to two decimals.';
  return '<label class="owner-input"><span>'+label+'</span><input type="number" inputmode="'+(count?'numeric':'decimal')+'" min="'+(count?1:0)+'" max="'+max+'" step="'+(count?'1':'.01')+'" placeholder="Unknown" data-owner-field="'+key+'" aria-invalid="'+(value==='invalid')+'" value="'+(ownerHas(value)?value:'')+'"><small class="owner-error">'+err+'</small></label>';
}
function ownerOutput(f: Subject, m: OwnerRecord) {
  return ownerLines(f,m).map(([label,body])=>'<div><dt>'+label+'</dt><dd>'+body+'</dd></div>').join('');
}
export function ownerHTML(f: Subject, options: Ownership | null) {
  const m = ownerRecord(options?.byFinding?.[f.id]);
  return '<div class="owner-model"><p class="owner-intro">Model the proposed business using your own assumptions. These figures apply only to this finding.</p>'+
    '<div class="owner-fields">'+ownerChoices('mode','Ownership path',{build:'Build',buy:'Buy'},m.mode)+
    ownerChoices('goal','Annual revenue scenario',{large:'$10M or more',small:'Under $2M'},m.goal)+'</div>'+
    '<div class="owner-fields">'+ownerField('revenue','Annual recognized revenue ($)',m.revenue)+ownerField('costs','All-in annual costs before tax ($)',m.costs)+ownerField('tax','Effective tax rate (%)',m.tax)+'</div>'+
    '<p class="owner-help">Include market pay for working owners, managers and contractors, operating expenses, and interest. Losses receive no tax credit.</p>'+
    '<div class="owner-fields">'+ownerChoices('remote','Remote operating coverage',{unknown:'Unverified',digital:'All work can be done remotely',covered:'Paid operator and backup cover on-site work',onsite:'Owner must be on site'},m.remote)+'</div>'+
    '<div class="owner-exposure"'+(m.mode==='buy'?'':' hidden')+'>'+ownerField('share','Largest paying group (% of revenue)',m.share)+
    '<p class="owner-help">Use the business you would buy. Count brands with the same parent or a shared cancellation right together.</p></div>'+
    '<details class="owner-historical"'+(m.legacy?' open':'')+'><summary>Earlier search limits (optional)</summary>'+
    '<label class="owner-check"><input type="checkbox" data-owner-field="legacy"'+(m.legacy?' checked':'')+'>Apply earlier limits to this scenario</label>'+
    '<div class="owner-legacy-fields"'+(m.legacy?'':' hidden')+'>'+ownerField('people','Total people, including the owner',m.people)+
    '<p class="owner-help">Count each person needed, including regular contractors. The earlier ceiling was nine people.</p>'+
    '<div class="owner-legacy-build"'+(m.mode==='build'?'':' hidden')+'><div class="owner-fields">'+ownerField('legacyShare','Largest paying group (% of sales)',m.legacyShare)+ownerField('maxShare','Your maximum group share (%)',m.maxShare)+'</div>'+
    '<p class="owner-help">Group customers under common control. Choose your own maximum for this build.</p></div></div></details>'+
    '<dl class="owner-output">'+ownerOutput(f,m)+'</dl></div>';
}
export function ownerChange(event: {target: OwnerInput}, state: Subject & {ownership: Ownership}) {
  const target = event.target;
  const key = target?.dataset?.ownerField;
  if (!key || !Object.hasOwn(ownerDefaults,key) || !ownerValidId(state.id)) return false;
  const options = ownerRestore(state.ownership);
  const current = ownerRecord(options.byFinding[state.id]);
  const raw = key==='legacy' ? target.checked===true : target.validity?.badInput ? 'invalid' : target.value;
  const next = ownerRecord({...current,[key]:raw});
  options.byFinding[state.id] = next;
  state.ownership = options;
  const panel = target.closest?.('.owner-model');
  if (panel) {
    if (Object.hasOwn(ownerLimits,key)) target.setAttribute?.('aria-invalid',String(next[key as keyof OwnerRecord]==='invalid'));
    panel.querySelector<HTMLElement>('.owner-exposure')!.hidden = next.mode!=='buy';
    panel.querySelector<HTMLElement>('.owner-legacy-fields')!.hidden = !next.legacy;
    panel.querySelector<HTMLElement>('.owner-legacy-build')!.hidden = next.mode!=='build';
    panel.querySelector<HTMLElement>('.owner-output')!.innerHTML = ownerOutput({id:state.id},next);
  }
  return true;
}
