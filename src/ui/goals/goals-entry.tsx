import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Action, Event, Receipt, WorkspaceEvent } from '../../../server/contracts.ts';
import type { Row } from '../../../ontology/records.ts';
import type { GoalView } from '../../../server/queries.ts';
import { Goals, type GoalsData } from './Goals';
import { Areas, type AreaData, type AreaFilter } from './Areas';
import type { ReviewerProps } from './Reviewer';

const today = () => new Date().toISOString().slice(0, 10);
const daily = (): AreaFilter => ({ day: today(), period: 'today', area: '' });
function pending<T extends Event | WorkspaceEvent>(history: T[]) {
  const closed = new Set(history.filter((e) => e.status !== 'pending').map((e) => e.proposalId));
  return history.filter((e) => e.status === 'pending' && !closed.has(e.proposalId));
}

const hosted=!!document.body.dataset.hosted;
function App() {
  useEffect(()=>{ if(hosted) void run('owner'); },[]);
  const [session, setSession] = useState(hosted?'owner':'');
  const [page, setPage] = useState<'workspace' | 'goals'>(hosted && location.pathname==='/workspace'?'workspace':'goals');
  useEffect(() => {
    document.title = (page === 'goals' ? 'Goals' : 'Workspace') + ' · Intelli';
  }, [page]);
  const [data, setData] = useState<GoalsData>();
  const [areas, setAreas] = useState<AreaData>();
  const [filter, setFilter] = useState(daily);
  const [busy, setBusy] = useState(hosted);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [failedProposal, setFailedProposal] = useState<ReviewerProps['failedProposal']>();
  function clear() {
    setFailedProposal(undefined);
    setSession('');
    setData(undefined);
    setAreas(undefined);
    setFilter(daily());
    setMessage('');
    setError('');
  }
  async function run(
    token: string,
    target = page,
    selection = filter,
    action?: Action,
    payload?: Record<string, unknown>
  ) {
    setBusy(true);
    setMessage('');
    setError('');
    if (target !== page) {
      setFailedProposal(undefined);
      setPage(target);
      setData(undefined);
      setAreas(undefined);
    }
    const headers = { ...(hosted?{}:{authorization:'Bearer '+token}), 'content-type': 'application/json' };
    async function request(path: string, body?: Record<string, unknown>) {
      const response = await fetch('/api/' + path, {
        headers,
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
      });
      if(hosted && response.status===401) location.reload();
      if (!response.ok) throw Error(String(response.status));
      return response.json();
    }
    async function collect<T>(view: string, params: Record<string, string> = {}) {
      const items: T[] = [];
      const query = new URLSearchParams({ ...params, limit: '100' });
      let cursor: string | null = null;
      do {
        if (cursor) query.set('cursor', cursor);
        const result: { items: T[]; nextCursor: string | null } = await request(view + '?' + query);
        items.push(...result.items);
        cursor = result.nextCursor;
      } while (cursor);
      return items;
    }
    try {
      if (action) {
        const receipt: Receipt = await request('actions/' + action, {
          ...payload,
          requestId: crypto.randomUUID(),
        });
        if (action === 'create_area' && receipt.areaId) selection = { ...selection, area: receipt.areaId };
        if (action === 'link_area') selection = { ...selection, area: String(payload?.areaId) };
      }
      if (target === 'workspace') {
        const { day, period, area } = selection;
        const view: Record<string, string> = { day, workspace: period };
        if (area) view[area === '*' ? 'unassigned' : 'areaId'] = area === '*' ? 'true' : area;
        const [list, projects, work, history] = await Promise.all([
          collect<AreaData['areas'][number]>('today', { workspace: 'areas', day }),
          collect<AreaData['projects'][number]>('today', { workspace: 'projects', day }),
          collect<AreaData['work'][number]>('today', view),
          day === today() ? collect<WorkspaceEvent>('today', { workspace: 'history', day }) : [],
        ]);
        setAreas({ areas: list, projects, work, pending: pending(history) });
        setFilter(selection);
      } else {
        const [goals, decisions] = await Promise.all([
          collect<GoalView>('goals'),
          collect<Event>('decisions'),
        ]);
        const history = decisions.filter((e) => 'requestId' in e);
        const proposals = pending(history);
        const ids = new Set(proposals.flatMap(proposal => proposal.evidenceIds));
        const evidence: GoalsData['evidence'] = new Map();
        // Resolve only the references currently under review, with the same
        // credentials. An inaccessible or missing reference has one fallback.
        await Promise.all([...ids].map(async id => {
          try {
            const [item] = await collect<Row>('evidence', { id });
            if (item?.id === id) evidence.set(id, item);
          } catch (error) {
            if (error instanceof Error && ['401', '403'].includes(error.message)) throw error;
          }
        }));
        setData({ goals, history, pending: proposals, evidence });
      }
      setFailedProposal(undefined);
      setSession(token);
      if (action) setMessage(action === 'record_progress'
        ? 'Report saved for ' + payload?.period + '. Verified income is unchanged.'
        : 'Saved. Workspace refreshed.');
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === '401') clear();
      if (code === '403' || code === '404') {
        setData(undefined);
        setFailedProposal(undefined);
        setAreas(undefined);
        setFilter(daily());
      }
      const message =
        code === '409'
          ? 'This record changed. Reload and check the latest version before deciding.'
          : code === '401'
            ? 'Sign in with a valid local token.'
            : code === '403'
              ? 'This credential cannot perform that action.'
              : code === '400'
                ? 'Check the values, dates and units.'
                : 'Workspace unavailable. ' +
                  (session ? 'Reload to check what was saved.' : 'Try signing in again.');
      const id = action ? payload?.proposalId : target === page ? failedProposal?.id : undefined;
      if (typeof id === 'string' && !['401', '403', '404'].includes(code)) {
        setFailedProposal({ id, message });
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }
  const reviewer: ReviewerProps = {
    signedIn: !!session,
    busy,
    error,
    failedProposal,
    message,
    login: (token) => void run(token),
    reload: () => void run(session),
    logout: hosted ? async()=>{ if((await fetch('/auth/logout',{method:'POST'})).ok) location.assign('/'); } : clear,
    navigate:
      hosted || document.body.dataset.workspace === 'off'
        ? undefined
        : (to) => (session ? void run(session, to, daily()) : setPage(to)),
    save: (action, payload) => void run(session, page, filter, action, payload),
  };
  return page === 'workspace' ? (
    <Areas
      {...reviewer}
      data={areas}
      filter={filter}
      currentDay={today()}
      browse={(next) => void run(session, page, next)}
    />
  ) : (
    <Goals {...reviewer} data={data} />
  );
}
createRoot(document.getElementById('root')!).render(<App />);
