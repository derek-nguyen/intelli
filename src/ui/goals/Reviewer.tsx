import type { FormEvent, ReactNode } from 'react';
import { Panel, Workspace } from '../Workspace';
import type { Action } from '../../../server/contracts.ts';

export interface ReviewerProps {
  signedIn: boolean;
  busy: boolean;
  message?: string;
  error?: string;
  login: (token: string) => void;
  reload: () => void;
  logout: () => void;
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
  return (
    <Workspace
      navigation={
        <>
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
              {to === 'goals' ? 'Goals' : 'Workspace'}
            </a>
          ))}
          {navigate && <a href="/knowledge">Knowledge Base</a>}
          {navigation}
        </>
      }
    >
      <div className="goals" id={page}>
        <header className="page-bar">
          <div>
            <h1>{page === 'goals' ? 'Goals' : 'Workspace'}</h1>
            <p className="subtitle">Local workspace · Synthetic records</p>
          </div>
          {signedIn && (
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
        <div role="status">{busy ? 'Loading workspace…' : message}</div>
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
