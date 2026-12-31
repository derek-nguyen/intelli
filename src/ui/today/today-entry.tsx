import { createRoot } from 'react-dom/client';
import { samples, Today } from './Today';

const now = new Date();
createRoot(document.getElementById('root')!).render(<Today now={now} briefing={samples(now)}/>);
