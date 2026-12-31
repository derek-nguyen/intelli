import type { CatalogEntry, CatalogReviews } from './filing.ts';

export const filingCatalog: CatalogEntry[] = [{
  type:'business-idea', title:'Sample forecasting studio', path:'wiki/business/opportunities/sample-studio.md',
  status:'research', evidence:'desk-research', date:'2026-01-05', url:'./review.html'
}];
export const filingCatalogReviews: CatalogReviews = {
  region:{links:[['sample-studio','Related workflow','The studio forecasts unit sales. A retailer moving inventory between regions is a separate risk.']]}
};
