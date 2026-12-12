// Snapshot of canonical business-idea frontmatter, in title order.
// Tuple fields: type, title, repository path, idea_status, evidence_level, status_updated.
const filingCatalogRows = [
  ["business-idea", "Accounts Payable Reconciliation Service", "wiki/business/opportunities/accounts-payable-reconciliation-service.md", "researched", "desk-research", "2026-12-09"],
  ["business-idea", "Acquisition-readiness and diligence desk", "wiki/business/opportunities/acquisition-readiness-desk.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Address-change concierge", "wiki/business/opportunities/address-change-concierge.md", "researched", "desk-research", "2026-11-10"],
  ["business-idea", "Affiliate and creator link infrastructure", "wiki/business/opportunities/link-redirect-monetization-opportunity.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Agentic SEO Platform", "wiki/business/opportunities/agentic-seo-platform.md", "researched", "desk-research", "2026-12-10"],
  ["business-idea", "AI cost and privacy routing service", "wiki/business/opportunities/distributed-infrastructure-marketplace-opportunities.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "AI governance and model-risk operations", "wiki/business/opportunities/ai-governance-operations.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "AI video production for kitchenware brands", "wiki/business/opportunities/ai-video-production.md", "researched", "desk-research", "2026-12-01"],
  ["business-idea", "AI workflow and company-brain implementation", "wiki/business/opportunities/ai-workflow-implementation.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Amazon FBA packaging decisions before reorder", "wiki/business/opportunities/amazon-fba-packaging-decisions.md", "researched", "desk-research", "2026-12-12"],
  ["business-idea", "Amazon seller operating data", "wiki/business/opportunities/amazon-seller-operating-data.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Analytics operating system for small operators", "wiki/business/opportunities/small-operator-analytics.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Apartment home-office acoustic products", "wiki/business/opportunities/apartment-home-office-acoustic-products.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Customizable household finance app", "wiki/business/opportunities/consumer-finance-customization-demand.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Dealer warranty claim administration", "wiki/business/opportunities/dealer-warranty-claim-administration.md", "researched", "desk-research", "2026-12-12"],
  ["business-idea", "Deepfake And Impersonation Removal Service", "wiki/business/opportunities/deepfake-impersonation-removal-service.md", "researched", "desk-research", "2026-10-26"],
  ["business-idea", "Document-intake and client-chase operations", "wiki/business/opportunities/document-intake-operations.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Electrical Permit Coordination", "wiki/business/opportunities/electrical-permit-coordination.md", "researched", "desk-research", "2026-12-09"],
  ["business-idea", "EV charging reliability and site operations", "wiki/business/opportunities/ev-charging-operations.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Evidence-backed competitive intelligence radar", "wiki/business/opportunities/competitive-intelligence-radar.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Factory Cloud managed AI delivery", "wiki/business/opportunities/managed-ai-software-delivery.md", "captured", "hypothesis", "2026-10-16"],
  ["business-idea", "Freight Invoice Auditing", "wiki/business/opportunities/freight-invoice-auditing.md", "researched", "desk-research", "2026-12-09"],
  ["business-idea", "Grocery promotion verification for food brands", "wiki/business/opportunities/grocery-promotion-verification.md", "researched", "desk-research", "2026-12-12"],
  ["business-idea", "Home-service revenue recovery desk", "wiki/business/opportunities/home-service-revenue-recovery.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Independent grocery workflow tools", "wiki/business/opportunities/independent-grocery-operating-systems.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Local visibility and AI-search operations", "wiki/business/opportunities/local-visibility-operations.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Manufacturing purchase-price drift checker", "wiki/business/opportunities/ten-k-software-opportunity-discovery.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Mobile credential handoff for VPS users", "wiki/business/opportunities/mobile-vps-credential-handoff.md", "captured", "hypothesis", "2026-11-03"],
  ["business-idea", "Niche AI creative testing service", "wiki/business/opportunities/ai-creative-testing.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Pet insurance workflow and distribution", "wiki/business/opportunities/pet-insurance-market-gap.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Regional specialty frozen-food distribution", "wiki/business/opportunities/regional-specialty-frozen-food-distribution.md", "researched", "desk-research", "2026-12-12"],
  ["business-idea", "Retail Deduction Recovery", "wiki/business/opportunities/retail-deduction-recovery.md", "researched", "desk-research", "2026-12-09"],
  ["business-idea", "Seller Financial Readiness", "wiki/business/opportunities/seller-financial-readiness.md", "researched", "desk-research", "2026-12-09"],
  ["business-idea", "Senior Move Management", "wiki/business/opportunities/senior-move-management.md", "researching", "desk-research", "2026-12-04"],
  ["business-idea", "Shopify merchant exception desk", "wiki/business/opportunities/shopify-exception-desk.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Specialist AI training-data services", "wiki/business/opportunities/ai-training-data-services.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Specialty healthcare denial operations", "wiki/business/opportunities/healthcare-denial-operations.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "TikTok Shop affiliate operations", "wiki/business/opportunities/tiktok-affiliate-operations.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Vendor Insurance Certificate Review", "wiki/business/opportunities/vendor-insurance-certificate-review.md", "researched", "desk-research", "2026-12-09"],
  ["business-idea", "Vertical agent connector implementation", "wiki/business/opportunities/agent-connector-business-opportunities.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Vertical Stripe recovery and reconciliation", "wiki/business/opportunities/stripe-revenue-reconciliation.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Veterinary diagnostics workflow tools", "wiki/business/opportunities/veterinary-diagnostics-workflows.md", "researched", "desk-research", "2026-10-16"],
  ["business-idea", "Walmart Marketplace wholesale resale", "wiki/business/opportunities/walmart-marketplace-wholesale-resale.md", "researched", "desk-research", "2026-12-12"]
];
const filingCatalogBase = 'https://github.com/derek-nguyen/second-brain/blob/main/';
const filingCatalog = filingCatalogRows.map(([type, title, path, status, evidence, date]) => ({
  type, title, path, status, evidence, date,
  url: filingCatalogBase + path.split('/').map(encodeURIComponent).join('/')
}));
const filingCatalogReviews = {
  'price-drift': {
    links: [
      ['ten-k-software-opportunity-discovery', 'Same hypothesis', 'The existing record tests a purchase-price review using machine-shop purchase exports. This industrial filing scan informed that record. Review new evidence there before opening another idea.']
    ]
  },
  promos: {
    links: [
      ['grocery-promotion-verification', 'Different decision', 'Checks whether a funded promotion actually ran in stores. This finding concerns the amount to accrue before retailer invoices arrive.'],
      ['retail-deduction-recovery', 'Different decision', 'Prepares disputes for invalid shortage deductions. This finding concerns matching later charges to an accounting estimate.']
    ]
  },
  freight: {
    links: [
      ['freight-invoice-auditing', 'Related workflow', 'Audits liftgate fees against shipment records. The filing reports higher outbound shipping costs. Invoices and agreed rates would show whether any charge was wrong.']
    ]
  },
  region: {
    note: 'No direct match was identified for forecasting a retailer’s regional reassignment. Search the catalog before proposing a new record.'
  },
  tariff: {
    note: 'The $15.6M covers all claims Vita Coco submitted. Repeated mentions describe one completed recovery. A new idea would need another buyer with recurring unresolved claims.'
  }
};
function catalogMatches(f) {
  const review = Object.hasOwn(filingCatalogReviews, f?.id) ? filingCatalogReviews[f.id] : undefined;
  return (review?.links || []).map(([slug, relationship, reason]) => {
    const record = filingCatalog.find(item => item.path === 'wiki/business/opportunities/' + slug + '.md');
    return {...record, relationship, reason};
  });
}
function catalogEscape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[character]);
}
function catalogKey(value) {
  return String(value).toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
}
function catalogLabel(value) {
  const text = String(value).replace(/-/g, ' ');
  return catalogEscape(text.charAt(0).toUpperCase() + text.slice(1));
}
function catalogLink(record) {
  return '<a href="' + catalogEscape(record.url) + '" target="_blank" rel="noopener noreferrer">' +
    catalogEscape(record.title) + ' ↗</a>';
}
function catalogMeta(record) {
  return catalogLabel(record.status) + ' · ' + catalogLabel(record.evidence) +
    (record.date ? ' · <time datetime="' + catalogEscape(record.date) + '">' + catalogEscape(record.date) + '</time>' : '');
}
function catalogResultHTML(query) {
  const terms = catalogKey(query).split(' ').filter(Boolean);
  const matches = filingCatalog.filter(record => {
    const searchable = catalogKey([record.title, record.path.split('/').pop().slice(0, -3), record.status, record.evidence, record.date].join(' '));
    return terms.every(term => searchable.includes(term));
  });
  const count = matches.length;
  const countLine = '<p class="fd-catalog-count" aria-live="polite">' + count + ' of ' + filingCatalog.length +
    ' ideas</p>';
  if (!count) return countLine + '<p class="fd-catalog-empty">No matches. Try a buyer, topic or evidence level.</p>';
  const list = records => '<ul class="fd-catalog-list">' + records.map(record =>
    '<li>' + catalogLink(record) + '<span class="fd-catalog-meta">' + catalogMeta(record) + '</span><button type="button" class="attach-idea" data-link-index="'+filingCatalog.indexOf(record)+'">Link to finding</button></li>'
  ).join('') + '</ul>';
  const limit = 4;
  const remaining = count - limit;
  return countLine + list(matches.slice(0, limit)) + (remaining > 0 ?
    '<details><summary>Show ' + remaining + ' more ' + (remaining === 1 ? 'idea' : 'ideas') + '</summary>' +
    list(matches.slice(limit)) + '</details>' : '');
}
function catalogHTML(f, query = '') {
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
function catalogSearch(root, query) {
  const results = root.querySelector('[data-catalog-results]');
  if (results) results.innerHTML = catalogResultHTML(query);
}
