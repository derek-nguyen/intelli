import { sources } from './beverage.ts';
import type { Finding, SourceFact, Packet } from './filing.ts';

const extraSources: typeof sources = {
  msm25: ['MSC Industrial Direct · FY2025 10-K', 'https://www.sec.gov/Archives/edgar/data/1003078/000100307825000123/msm-20250830.htm'],
  msm26: ['MSC Industrial Direct · FY2026 10-K', 'https://www.sec.gov/Archives/edgar/data/1003078/000100307826000110/msm-20260829.htm'],
  fast25: ['Fastenal · FY2025 10-K', 'https://www.sec.gov/Archives/edgar/data/815556/000081555626000009/fast-20251231.htm'],
  gww25: ['Grainger · FY2025 10-K', 'https://www.sec.gov/Archives/edgar/data/277135/000027713526000011/gww-20251231.htm'],
  eci: ['ECI · vendor price history in JobBOSS²', 'https://www.ecisolutions.com/blog/taking-back-control-of-material-costs/'],
  precoro: ['Precoro · matching documentation', 'https://help.precoro.com/matching-process']
};
Object.assign(sources, extraSources);

export const scanFilingKeys: Record<string, string[]> = {
  beverage: ['annual', 'quarter', 'zevia'],
  industrial: ['msm25', 'msm26', 'fast25', 'gww25']
};

export const extraFindings: Finding[] = [{
  id: 'price-drift',
  name: 'Purchase-price drift',
  title: 'Fragmented purchases can hide price changes',
  meta: 'Purchasing · Industrial supplies',
  tag: 'Investigate',
  tone: 'go',
  lead: 'MSC describes customers buying small quantities across suppliers. A machine-shop controller could test whether three supplier exports surface price changes worth investigating.',
  evidence: [
    ['Filing evidence', 'MSC reports fragmented purchases and duplicate purchase orders. Its own services include procurement improvement and savings reporting.', 'msm25'],
    ['Peer check', 'Fastenal already offers FASTCrib across multiple vendors. A new product would have to find exceptions missed by the shop’s existing tools.', 'fast25'],
    ['Desk-research limit', 'The saved assessment records no machine-shop exports, verified savings or paid pilot.']
  ],
  test: [
    ['Likely buyer', 'Controller, owner or purchasing lead at a 10–100-person U.S. machine shop with recurring industrial consumables purchases. This buyer profile is a hypothesis.'],
    ['Proposed offer', 'Charge $250 upfront for one consumables category, three suppliers and 3–6 months of redacted exports. Show the original rows and normalize pack size, quantity and unit price.'],
    ['Time and spending cap', 'Use a synthetic demo until two shops supply usable exports and describe unresolved cases. Cap the test at 32 founder hours and $60 over 60 days.'],
    ['Continue if', 'By day 30, secure three paid pilots. At least 90% of each shop’s top 20 flags must be valid comparisons. Two shops must verify $750 each in actionable benefit. By day 60, one must pay for a fresh-data repeat taking two operator hours or less.'],
    ['Stop if', 'Zero payments after ten qualified offers, or unusable records. Fewer than ten qualified offers leave demand unresolved. Log credits actually received separately from accepted corrections and staff time.']
  ],
  fit: [
    ['Unit economics assumption', 'At $250 for a repeat review, $10 in direct cash costs and two hours at $50 per hour leave $140 contribution before overhead and tax. At four hours the contribution falls to $40.'],
    ['Capacity', 'At 24 fulfillment hours per month, those assumptions allow 12 repeat reviews at two hours each, or six at four hours. Paid renewals, utilization and support time remain untested.'],
    ['Growth to test', 'Sell the first review directly to machine-shop owners. Compare assisted intake with self-serve intake using valid reports, payments and sales minutes per eligible shop.']
  ],
  related: 'Manufacturing purchase-price drift checker'
}];

const filingCodes = new Map([
  ['promos', 'COCO-01'], ['region', 'COCO-02'], ['freight', 'COCO-03'], ['tariff', 'COCO-04'], ['price-drift', 'MSM-01']
]);

export function scanMeta(finding: Finding) {
  const id = finding && finding.id;
  const code = filingCodes.get(id);
  if (!code) return {scanId:'unassigned',scanLabel:'Unassigned scan',company:'Unknown issuer',ticker:'',code:'Unassigned',initials:'?'};
  if (id === 'price-drift') return {scanId:'industrial',scanLabel:'Industrial supply',company:'MSC Industrial Direct',ticker:'MSM',code,initials:'MS'};
  return {scanId:'beverage',scanLabel:'Beverage brands',company:'Vita Coco',ticker:'COCO',code,initials:'VC'};
}

const filingProvenance = {
  annual: {label:'Vita Coco annual filing',group:'Vita Coco',period:'FY ended Dec 31, 2025',filed:'Feb 18, 2026',accessed:'Dec 12, 2026',accession:'0001482981-26-000022'},
  quarter: {label:'Vita Coco quarterly filing',group:'Vita Coco',period:'Quarter ended Sep 30, 2026',filed:'Oct 22, 2026',accessed:'Dec 12, 2026',accession:'0001482981-26-000185'},
  zevia: {label:'Zevia peer filing',group:'Zevia',period:'FY ended Dec 31, 2025',accessed:'Dec 12, 2026',accession:'0001437749-26-005601'},
  operator: {label:'Dream Pops controller interview',group:'Vividly',period:'Publication date unrecorded',accessed:'Dec 12, 2026'},
  vendor: {label:'Vividly product page',group:'Vividly',period:'Publication date unrecorded',accessed:'Dec 12, 2026'},
  msm25: {label:'MSC annual filing',group:'MSC Industrial Direct',period:'FY ended Aug 30, 2025',filed:'Oct 23, 2025',accessed:'Sep 17, 2026',accession:'0001003078-25-000123'},
  msm26: {label:'MSC follow-up filing',group:'MSC Industrial Direct',period:'FY ended Aug 29, 2026',accession:'0001003078-26-000110'},
  fast25: {label:'Fastenal peer filing',group:'Fastenal',period:'FY ended Dec 31, 2025',filed:'Feb 5, 2026',accessed:'Sep 17, 2026',accession:'0000815556-26-000009'},
  gww25: {label:'Grainger peer filing',group:'Grainger',period:'FY ended Dec 31, 2025',filed:'Feb 19, 2026',accessed:'Sep 17, 2026',accession:'0000277135-26-000011'},
  eci: {label:'JobBOSS² vendor article',group:'ECI',period:'Publication date unrecorded'},
  precoro: {label:'Precoro product documentation',group:'Precoro',period:'Publication date unrecorded'}
};

function filingFact(sourceKey: keyof typeof filingProvenance, section: string, statement: string, independence: string): SourceFact {
  return {...filingProvenance[sourceKey],url:sources[sourceKey][1],section,statement,independence};
}

const packetByFinding = new Map<string, Packet>([
  ['promos', {
    decision:'Investigate close effort with a food-brand controller.',
    unknown:'How much staff time and how many material exceptions remain after the brand uses its current promotion software?',
    nextTest:'Replay one closed month for one retailer. Match a redacted agreement, the accrual ledger and later deductions. Time the controller’s review and ask what they would pay for a repeat.',
    stop:'Drop the leakage claim without verified transaction errors. Reconsider the review offer if the existing tools resolve the exceptions within the controller’s time budget.',
    related:'In-store promotion verification and deduction recovery are adjacent jobs. The decision here is whether the controller recorded the obligation in the correct period.',
    growth:'Test controller referrals against unaided completion of a first report. Record confirmed exceptions, sales time and paid repeat reviews.',
    sourceFacts:[
      filingFact('annual','Critical audit matter on promotions and accrued expenses','The year-end accrual for promotions and marketing combined was $22.048M. Deloitte tested sampled agreements and subsequent payments. The filing quantifies the obligation, without estimating avoidable losses.','Issuer filing with an auditor’s account of its tests. Both descriptions refer to the same issuer and period.'),
      filingFact('operator','Controller interview on managing retailer promotions','Dream Pops’ controller described spending much of a Monday managing promotions before adopting Vividly.','Operator account published by Vividly. The vendor’s product page shares this publisher.'),
      filingFact('vendor','Trade promotion matching and accrual features','Vividly advertises matching, accrual review and proposed reversals.','Vendor feature claim. This page supplies no second buyer observation.'),
      filingFact('zevia','MD&A and Note 2 on promotional allowances','Zevia described historically insignificant differences between estimated and actual promotion and allowance costs. This challenges the assumption that brands routinely lose money on estimates.','Separate reporting issuer. Zevia’s experience does not measure Vita Coco’s close time.')
    ]
  }],
  ['region', {
    decision:'Investigate whether earlier retailer notices could change a supplier’s commitments.',
    unknown:'Could the supplier have changed a purchase order, labor commitment or production run before the customer reassigned the region?',
    nextTest:'Replay one real reassignment with a commercial planner. Align the dated notice, forecast and open commitments. Measure days of actionable warning and identify an order the planner could have changed.',
    stop:'Set this aside if notice arrived after commitments became irreversible, or if the planner already acted on the earliest available signal.',
    growth:'Test direct outreach to commercial planners with a recent reassignment. A referral would matter only after a planner identifies a recoverable decision.',
    sourceFacts:[
      filingFact('annual','MD&A, Americas private-label net sales','Americas private-label sales fell $27.2M, or 30.2%, in FY2025 as Vita Coco lost retail regions. The disclosure describes a business outcome.','Issuer account. No retailer or buyer has verified that earlier notice was available.'),
      filingFact('quarter','Private-label customer risk and major customers','A customer requested supply again in one lost region in early 2026. Separately, two customers accounted for 23% and 22% of sales in the first nine months. The filing does not identify either as the customer in the regional example.','Later disclosure from the same issuer. It changes the timeline and adds no independent buyer.')
    ]
  }],
  ['freight', {
    decision:'Obtain shipment-level evidence before testing a freight audit.',
    unknown:'How much of the increase survives adjustment for shipment count, routes, weight, contracted rates and service levels?',
    nextTest:'Use an authorized invoice batch for one lane. Compare like shipments against contract terms and actual volume. Separate verified discrepancies from ordinary freight costs.',
    stop:'Stop pursuing billing recovery if contracted rates and shipment mix explain the difference, or if an existing audit already resolves the exceptions.',
    related:'Freight invoice auditing is an existing research topic. A larger aggregate expense is only a lead for checking individual invoices.',
    growth:'Test whether logistics managers can produce a first lane-level comparison unaided. Sales-assisted intake may be necessary when rate sheets need interpretation.',
    sourceFacts:[
      filingFact('annual','Note 2, outbound shipping and handling','Outbound shipping and handling expense rose from $13.100M in FY2024 to $17.424M in FY2025. No invoice-level error rate or recoverable amount was disclosed.','Two annual expense observations in one issuer filing. Shipment mix, volume and rates remain competing explanations.')
    ]
  }],
  ['tariff', {
    decision:'Archive this completed recovery.',
    unknown:'No other importer with a recurring, unresolved filing and a budget for help has been identified in this scan.',
    nextTest:'Reopen only if another importer can provide an eligible claim, evidence of a recurring delay and a budget for resolving it.',
    stop:'Keep this case closed while repeated disclosures still describe the same fully paid claim batch.',
    sourceFacts:[
      filingFact('quarter','Tariff discussion, Q2 2026 refunds','Vita Coco reported about $15.6M in refunds in Q2. The payment covered all the claims it had submitted. Count one completed recovery across mentions.','One issuer, event and payment. Repeated mentions supply no new unpaid claim or paying buyer.')
    ]
  }],
  ['price-drift', {
    decision:'Test an export-based purchase-price review with a machine-shop controller.',
    unknown:'Do comparable cross-supplier rows reveal actionable differences beyond the buyer’s current system, with enough value to pay for another review?',
    nextTest:'After two shops show usable exports and unresolved cases, offer a $250 review of one category across three suppliers. Look for three paid pilots by day 30 and one paid fresh-data repeat by day 60.',
    stop:'Stop after zero payments from ten qualified offers or unusable exports. With fewer qualified offers, record demand as unresolved. A changed unit price alone cannot establish a billing error.',
    related:'The catalog already contains Manufacturing purchase-price drift checker, recorded as researched with desk evidence. Duplicated orders are a purchasing clue, not evidence of a duplicate invoice.',
    growth:'Compare founder-assisted intake with self-serve intake. Measure valid first reports and payments per eligible shop, sales minutes per purchase and a paid fresh-data repeat.',
    sourceFacts:[
      filingFact('msm25','Item 1, Industry Overview and Business Strategy, pp. 3–5','MSC describes fragmented purchases, duplicate purchase orders and existing inventory and procurement services. This suggests a purchasing job to investigate.','Distributor describing its customers. MSC supplied no buyer records or invoice-error rate.'),
      filingFact('msm26','Business discussion of purchasing complexity and supplier consolidation','MSC continued to describe complex purchasing and offered supplier consolidation. This is a later check on the operating context.','Same issuer across periods. Count one distributor, and keep the buyer-demand question open.'),
      filingFact('fast25','Item 1, Customer Sites and Sales Segmentation and Crib Management, pp. 2 and 5','Fastenal says FASTCrib can cover products from other vendors. Its larger-site sales priority does not establish that smaller firms lack alternatives.','Separate distributor and potential incumbent. A distributor observation does not establish demand from a machine shop.'),
      filingFact('gww25','Item 1, Customers and Products and Services, p. 6','Grainger distinguishes complex high-touch purchasing from simpler online purchases and offers KeepStock inventory management.','Separate distributor selling to these customers. Its segments do not establish the reachable buyer count.'),
      filingFact('eci','Article on controlling material costs in JobBOSS²','ECI describes vendor price history in JobBOSS². Ask a shop to show which comparison its current system misses.','Vendor product claim. No independent test of performance or switching intent.'),
      filingFact('precoro','Purchase-order and invoice matching documentation','Precoro documents invoice-to-order matching and discrepancy handling. A generic matching feature already has an alternative.','Separate software vendor. Its documentation establishes an alternative, not a paid customer for the proposed checker.')
    ]
  }]
]);

export function evidencePacket(finding: Finding): Packet {
  return packetByFinding.get(finding && finding.id) || {
    decision:'Review the source before assessing this finding.',
    unknown:'A checked source and a buyer observation have not been supplied.',
    nextTest:'Locate the original disclosure, identify the affected buyer and define a check that could change the decision.',
    stop:'Hold for evidence before treating this finding as an opportunity.',
    sourceFacts:[]
  };
}

export function evidenceHTML(finding: Finding) {
  const packet = evidencePacket(finding);
  const escape = (value: unknown) => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]!);
  const factsByPublisher = new Map<string, SourceFact[]>();
  for (const fact of packet.sourceFacts) {
    if (!factsByPublisher.has(fact.group)) factsByPublisher.set(fact.group, []);
    factsByPublisher.get(fact.group)!.push(fact);
  }
  const groups = Array.from(factsByPublisher, ([publisher,facts]) => {
    const entries = facts.map(fact => {
      const timing = [fact.period,fact.filed && 'Filed '+fact.filed,fact.accessed && 'Checked '+fact.accessed].filter(Boolean).join(' · ');
      return '<div class="ev-source"><a href="'+escape(fact.url)+'" target="_blank" rel="noopener noreferrer">'+escape(fact.label)+' ↗</a>'+
        '<p>'+escape(fact.statement)+'</p><p class="ev-origin">'+escape(fact.independence)+'</p>'+
        '<p class="ev-locator">'+escape(fact.section)+'<br>'+escape(timing)+(fact.accession?'<br>Accession '+escape(fact.accession):'')+'</p></div>';
    }).join('');
    return '<details class="ev-group"><summary>'+escape(publisher)+' <small>'+facts.length+' '+(facts.length===1?'source':'sources')+'</small></summary>'+entries+'</details>';
  }).join('');
  return '<section class="fd-evidence" aria-label="Evidence and decision"><h3>'+escape(packet.decision)+'</h3>'+
    '<dl><dt>Decisive unknown</dt><dd>'+escape(packet.unknown)+'</dd><dt>Next test</dt><dd>'+escape(packet.nextTest)+'</dd>'+
    '<dt>Stop or reopen if</dt><dd>'+escape(packet.stop)+'</dd></dl>'+
    (groups?'<h4>Sources by publisher</h4>'+groups:'<p>No source supplied.</p>')+'</section>';
}
