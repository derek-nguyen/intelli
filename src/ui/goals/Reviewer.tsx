import { useRef, useEffect, type FormEvent, type ReactNode } from 'react';
import { BookOpen, LayoutGrid, Target } from 'lucide-react';
import { Panel, Workspace } from '../Workspace';
import type { Action } from '../../../server/contracts.ts';

export interface ReviewerProps {
  signedIn: boolean;
  busy: boolean;
  message?: string;
  error?: string;
  failedProposal?: { id: string; message: string };
  login: (token: string) => void;
  reload: () => void;
  logout?: () => void;
  navigate?: (to: 'goals' | 'workspace') => void;
  save: (action: Action, payload: Record<string, unknown>) => void;
}

export function submit(handler: (get: (name: string) => string, button: string) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    handler((name) => String(fields.get(name) ?? '').trim(), button?.value ?? '');
  };
}

export function VerdictForm({
  proposalId, expectedVersion, stale, busy, save, reload, failedProposal,
}: Pick<ReviewerProps, 'busy' | 'save' | 'reload' | 'failedProposal'> & {
  proposalId?: string;
  expectedVersion: number;
  stale: boolean;
}) {
  const reason = useRef<HTMLInputElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  const failure = !proposalId ? 'Missing request ID. Reload the workspace.' :
    failedProposal?.id === proposalId ? failedProposal.message : undefined;
  const locked = busy || !!failure || !!failedProposal;
  useEffect(() => {
    if (failure) alert.current?.focus();
  }, [failure]);
  // No default submit button. Even implicit submission from a mobile keyboard is inert.
  function decide(action: 'approve_change' | 'reject_change') {
    if (locked || (stale && action === 'approve_change')) return;
    if (!reason.current?.reportValidity()) return;
    save(action, { proposalId, expectedVersion, reason: reason.current.value.trim() });
  }
  return (
    <form onSubmit={event => event.preventDefault()}>
      <label>
        Review reason
        <input ref={reason} required maxLength={200} name="reason" pattern=".*\S.*" />
      </label>
      <button type="button" disabled={locked || stale}
        onClick={() => decide('approve_change')}>Approve</button>
      <button type="button" disabled={locked}
        onClick={() => decide('reject_change')}>Reject</button>
      {failure && (
        <div className="review-error" role="alert" tabIndex={-1} ref={alert}>
          <p>{failure}</p>
          <button type="button" disabled={busy} onClick={reload}>Refresh request</button>
        </div>
      )}
    </form>
  );
}

export function Reviewer({
  page,
  navigation,
  children,
  signedIn,
  busy,
  message,
  error,
  login,
  reload,
  logout,
  navigate,
}: ReviewerProps & { page: 'goals' | 'workspace'; navigation?: ReactNode; children?: ReactNode }) {
  // A deep link can arrive before the requested section is mounted.
  const ready = !!children;
  useEffect(() => {
    if (ready && ['#projects', '#requests', '#suggestions', '#history'].includes(location.hash))
      document.getElementById(location.hash.slice(1))?.focus();
  }, [ready, page]);
  return (
    <Workspace
      active={page}
      label={document.body.dataset.hosted?'Private':undefined}
      navigation={
        <>
          {!document.body.dataset.hosted && <>
            <h2>Local review</h2>
            {(navigate ? (['goals', 'workspace'] as const) : [page]).map((to) => (
              <a
                key={to}
                href={'#' + to}
                aria-current={to === page ? 'page' : undefined}
                onClick={(event) => {
                  if (busy) {
                    event.preventDefault();
                    return;
                  }
                  if (to !== page && navigate) {
                    event.preventDefault();
                    navigate(to);
                    window.scrollTo(0, 0);
                  }
                }}
              >
                {to === 'goals' ? <Target aria-hidden="true"/> : <LayoutGrid aria-hidden="true"/>}
                {to === 'goals' ? 'Goals' : 'Workspace'}
              </a>
            ))}
            {navigate && <a href="/knowledge"><BookOpen aria-hidden="true"/>Knowledge Base</a>}
          </>}
          {navigation && <h2 className="on-page">On this page</h2>}
          {navigation}
        </>
      }
    >
      <div className="goals" id={page}>
        <header className="page-bar">
          <div>
            <h1>{page === 'goals' ? 'Goals' : 'Workspace'}</h1>
            {!document.body.dataset.hosted && <p className="subtitle">Local workspace · Synthetic records</p>}
          </div>
          {signedIn && logout && (
            <div className="controls">
              <button onClick={reload} disabled={busy}>
                Reload
              </button>
              <button onClick={logout} disabled={busy}>
                Sign out
              </button>
            </div>
          )}
        </header>
        {error && (
          <p role="alert" className="warning">
            {error}
          </p>
        )}
        <div role="status">{busy ? (page === 'goals' ? 'Loading goals…' : 'Loading workspace…') : message}</div>
        {!signedIn && !busy && (
          <Panel title="Sign in to your workspace">
            <p>Use your local reviewer token. It clears when you reload the page.</p>
            <form className="sign-in" onSubmit={submit((get) => login(get('token')))}>
              <label>
                Reviewer token
                <input name="token" type="password" autoComplete="off" required />
              </label>
              <button className="primary">Sign in</button>
            </form>
          </Panel>
        )}
        {signedIn && children}
      </div>
    </Workspace>
  );
}
