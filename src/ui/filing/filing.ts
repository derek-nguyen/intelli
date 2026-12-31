export type StudyItem = [label: string, body: string, source?: string];
export interface Finding {
  id: string;
  name: string;
  title: string;
  meta: string;
  tag: string;
  tone: string;
  lead: string;
  evidence: StudyItem[];
  test: StudyItem[];
  fit?: StudyItem[];
  related: string;
}

export interface SourceFact {
  label: string;
  group: string;
  url: string;
  period: string;
  filed?: string;
  accessed?: string;
  accession?: string;
  section: string;
  statement: string;
  independence: string;
}

export interface Packet {
  decision: string;
  unknown: string;
  nextTest: string;
  stop: string;
  growth?: string;
  related?: string;
  sourceFacts: SourceFact[];
}

export interface CatalogEntry {
  type: string;
  title: string;
  path: string;
  status: string;
  evidence: string;
  date: string;
  url: string;
}

export type CatalogReviews = Record<string, {
  links?: [slug: string, relationship: string, reason: string][];
  note?: string;
}>;
