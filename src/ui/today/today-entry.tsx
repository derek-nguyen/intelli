import { createRoot } from 'react-dom/client';
import { samples, Today } from './Today';

const root = createRoot(document.getElementById('root')!);
function refresh() {
  const now = new Date();
  root.render(<Today now={now} briefing={samples(now)}/>);
}
refresh();
setInterval(refresh, 60_000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
