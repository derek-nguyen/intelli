import studio from '../ontology/studio.ts';
import {review, validate} from '../ontology/review.ts';
const records = studio();
validate(records);
const days = ['2026-01-05', '2026-01-07', '2026-01-09'];
console.log(JSON.stringify(days.map(day => review(records, day))).replaceAll('<', '\\u003c'));
