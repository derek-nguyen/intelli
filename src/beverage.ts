import type { Finding } from './filing.ts';

export const sources: Record<string, [string, string]> = {
  annual:['Vita Coco · FY2025 10-K','https://www.sec.gov/Archives/edgar/data/1482981/000148298126000022/coco-20251231.htm'],
  quarter:['Vita Coco · Q3 2026 10-Q','https://www.sec.gov/Archives/edgar/data/1482981/000148298126000185/coco-20260930.htm'],
  zevia:['Zevia · FY2025 10-K','https://www.sec.gov/Archives/edgar/data/1854139/000143774926005601/zvia20251231_10k.htm'],
  operator:['Dream Pops · controller interview','https://www.govividly.com/blog/vividly-dream-pops-navigate-trade-spend-management'],
  vendor:['Vividly · product features','https://www.govividly.com/trade-spend-analysis']
};
export const findings: Finding[] = [
  {id:'promos',name:'Retail promotion accruals',title:'Promotion invoices can arrive after close',meta:'Finance · Month-end close',tag:'Investigate',tone:'go',lead:'Vita Coco estimates retailer promotion costs before the invoices arrive. A product to test would match later charges to those estimates and flag differences for the controller.',
   evidence:[['Filing evidence','$22.05M in accrued promotions and marketing combined at year-end 2025. This measures an obligation. The filing gives no estimate of avoidable losses.','annual'],['Operator evidence','Dream Pops’ controller described reviewing promotions in spreadsheets and sending questionable charges to sales. Vividly published the customer account.','operator'],['Counterevidence','Zevia says its promotional estimates have historically been close to actual costs. The better question is how much staff time reconciliation takes.','zevia']],
   test:[['Likely buyer','Controller at an independent food or beverage brand that sells through retailers.'],['First test','For one retailer and one closed month, match the promotion agreement, accrual ledger and later deductions. Show the controller only unmatched or wrong-period entries.'],['Measure','Compare time to close, confirmed exceptions and the effort needed to repeat next month. Ask what the current system already resolves.'],['Existing alternative','Vividly offers promotion matching, live accruals and proposed reversals. A paid test needs to uncover a gap.','vendor']],
   related:'Grocery promotion verification · Retail deduction recovery'},
  {id:'region',name:'Lost retail regions',title:'Retailers reassigned private-label regions',meta:'Commercial · Retail accounts',tag:'Needs buyer evidence',tone:'check',lead:'Americas private-label sales fell $27.2M in FY2025. Vita Coco attributed the decline to lower volume after losing regions with key retailers.',
   evidence:[['Filing evidence','The $27.2M decline was 30.2% of prior-year Americas private-label sales. The company reported the figure for the segment.','annual'],['Later development','One significant customer requested supply again in one lost region in early 2026. Two customers accounted for 45% of company sales in the first nine months.','quarter'],['Open question','How much warning did the supplier get, and which purchasing or inventory decisions could have changed?']],
   test:[['Likely buyer','Commercial planning lead at a private-label manufacturer.'],['First test','Replay a lost region with a buyer using dated retailer notices, forecasts and open supply commitments.'],['Measure','Days of additional warning and purchase orders a planner could actually have adjusted.']],
   related:''},
  {id:'freight',name:'Domestic logistics costs',title:'Outbound shipping costs rose',meta:'Operations · Freight',tag:'Needs cost data',tone:'check',lead:'Outbound shipping and handling rose from $13.10M in FY2024 to $17.42M in FY2025. The filings give only part of the explanation.',
   evidence:[['Filing evidence','Note 2 reports the annual outbound distribution expense. Changes in shipment volume or mix could explain part of the increase.','annual'],['Later development','Lower ocean freight helped gross margin over the first nine months of 2026, while higher domestic logistics costs offset part of the benefit.','quarter'],['Missing evidence','Comparable shipments, contracted rates, billed amounts and units shipped by route.']],
   test:[['Likely buyer','Logistics manager at a beverage brand shipping to multiple retailers.'],['First test','Compare similar shipments on one lane. Reconcile carrier invoices against the agreed rates and actual volume.'],['Measure','Verified billing differences and hours spent investigating them.']],
   related:'Freight invoice auditing'},
  {id:'tariff',name:'Tariff refund claims',title:'Refunds covered all submitted claims',meta:'Finance · Import duties',tag:'Resolved',tone:'',lead:'Vita Coco received $15.6M in Q2 2026 after submitting refund claims for eligible tariffs paid in earlier periods.',
   evidence:[['Filing evidence','The September quarterly filing says the Q2 payment covered every claim the company submitted.','quarter'],['Disposition','Treat repeat mentions as one completed recovery. The filing identifies no remaining unpaid submitted claim.']],
   test:[['Research decision','Archive this event unless another importer identifies a recurring, unresolved job.'],['Evidence to reopen','A buyer with new eligible filings, a documented delay and a budget for help.']],
   related:''}
];
