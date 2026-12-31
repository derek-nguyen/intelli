import { createRoot } from 'react-dom/client';
import { DecisionReview, type ReviewSnapshot } from './Review';

const reviews: ReviewSnapshot[] = JSON.parse(document.getElementById('snapshots')!.textContent!);
createRoot(document.getElementById('root')!).render(<DecisionReview reviews={reviews}/>);
