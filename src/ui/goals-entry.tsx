import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Action, Event } from '../../server/contracts.ts';
import type { GoalView } from '../../server/queries.ts';
import { Goals, type GoalsData } from './Goals';

function App() {
  const [session, setSession] = useState('');
  const [data, setData] = useState<GoalsData>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  function clear() {
    setSession('');
    setData(undefined);
    setMessage('');
    setError('');
  }
  async function run(token: string, action?: Action, payload?: Record<string, unknown>) {
    setBusy(true);
    setError('');
    setMessage('');
    const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
    async function request(path: string, body?: Record<string, unknown>) {
      const response = await fetch('/api/' + path, {
        headers,
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
      });
      if (!response.ok) throw Error(String(response.status));
      return response.json();
    }
    async function collect<T>(view: string) {
      const items: T[] = [];
      let cursor: string | null = null;
      do {
        const page: { items: T[]; nextCursor: string | null } = await request(
          view + '?limit=100' + (cursor ? '&cursor=' + cursor : '')
        );
        items.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      return items;
    }
    try {
      if (action) await request('actions/' + action, { ...payload, requestId: crypto.randomUUID() });
      const [goals, decisions] = await Promise.all([collect<GoalView>('goals'), collect<Event>('decisions')]);
      const history = decisions.filter((e) => 'requestId' in e);
      const closed = new Set(history.filter((e) => e.status !== 'pending').map((e) => e.proposalId));
      setData({
        goals,
        history,
        pending: history.filter((e) => e.status === 'pending' && !closed.has(e.proposalId)),
      });
      setSession(token);
      if (action) setMessage('Saved. Workspace refreshed.');
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === '401') clear();
      setError(
        code === '409'
          ? 'This record changed. Reload and check the latest version before deciding.'
          : code === '401'
            ? 'Sign in with a valid local token.'
            : code === '403'
              ? 'This credential cannot perform that action.'
              : code === '400'
                ? 'Check the values, dates and units.'
                : 'Workspace unavailable. ' +
                  (session ? 'Reload to check what was saved.' : 'Try signing in again.')
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Goals
      signedIn={!!session}
      data={data}
      busy={busy}
      message={message}
      error={error}
      login={(token) => void run(token)}
      reload={() => void run(session)}
      logout={clear}
      save={(action, payload) => void run(session, action, payload)}
    />
  );
}
createRoot(document.getElementById('root')!).render(<App />);
