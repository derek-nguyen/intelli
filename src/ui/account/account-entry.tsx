import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Copy, KeyRound } from 'lucide-react';
import { AgentList, type AgentListState } from './AgentList';
import { Brand, OwnerSections } from '../Workspace';

type State = 'setup' | 'login' | 'active';

async function request(path: string, body?: object) {
  const response = await fetch(
    '/auth/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!response.ok) {
    if (response.status === 401 && path !== 'login') location.reload();
    throw Error(
      response.status === 429
        ? 'Too many attempts. Wait a minute and try again.'
        : response.status === 401
          ? 'Check your username and password.'
          : response.status === 409
            ? 'An owner already exists. Reload to sign in.'
            : response.status === 403
              ? 'Complete setup on localhost before enabling a remote address.'
              : 'Could not complete the request. Check the fields and reload to confirm the current state.',
    );
  }
  return response.json();
}

function Account() {
  const [oidc, setOidc] = useState<string>();
  const [state, setState] = useState<State>();
  const [agents, setAgents] = useState<AgentListState>('loading');
  const [secret, setSecret] = useState('');
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const setup = state === 'setup',
    active = state === 'active';
  const title = active ? 'Settings' : setup ? 'Create your owner account' : 'Sign in to Intelli';
  async function refresh() {
    setAgents('loading');
    try {
      const list = await request('tokens');
      if (!Array.isArray(list) || !list.every(agent =>
        typeof agent?.id === 'string' && typeof agent.name === 'string' &&
        typeof agent.writable === 'boolean' && typeof agent.expires_at === 'string' &&
        Number.isFinite(Date.parse(agent.expires_at))
      )) throw Error();
      setAgents(list);
    } catch {
      setAgents('failed');
    }
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(async () => {
      const { state, oidc } = await request('state');
      setOidc(oidc);
      if (state === 'login' && new URLSearchParams(location.search).get('signin') === 'failed') {
        setMessage('Sign-in failed. Try again or use your password.');
        history.replaceState(null, '', location.pathname);
      }
      // A cross-site note link can omit the strict session cookie on initial navigation.
      if (state === 'active' && location.pathname !== '/settings') {
        location.reload();
        return;
      }
      setState(state);
      if (state === 'active') await refresh();
    });
  }, []);
  useEffect(() => {
    document.title = title + ' · Intelli';
  }, [title]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void run(async () => {
      if (!active) {
        await request(setup ? 'setup' : 'login', Object.fromEntries(fields));
        location.reload();
        return;
      }
      const { token } = await request('tokens', {
        name: fields.get('name'),
        days: Number(fields.get('days')),
        writable: fields.has('write'),
      });
      setSecret(token);
      form.reset();
      await refresh();
    });
  }
  return (
    <>
      {active ? <OwnerSections active="settings" /> : <header><Brand /></header>}
      <main className={active ? 'settings' : 'signin'}>
        <div className="account-title">
          {state && <h1>{title}</h1>}
          {active && (
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await request('logout', {});
                  location.replace('/');
                })
              }
            >
              Sign out
            </button>
          )}
        </div>
        {message && <p role="alert">{message}</p>}
        {!state && busy && <p role="status">Loading account…</p>}
        {state === 'login' && oidc && (
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const hash =
                  /^#[a-f0-9-]{32,64}$/.test(location.hash) && location.pathname.startsWith('/knowledge')
                    ? location.hash
                    : '';
                const result = await request('oidc/start', { destination: location.pathname + hash });
                location.assign(result.url);
              })
            }
          >
            Continue with {oidc}
          </button>
        )}
        {state && !active && (
          <form onSubmit={submit}>
            {setup && <p>This account manages your workspace, notes and agent access.</p>}
            <label>
              Username
              <input required name="username" maxLength={80} autoComplete="username" />
            </label>
            <label>
              Password
              <input
                required
                name="password"
                type={show ? 'text' : 'password'}
                minLength={12}
                maxLength={256}
                autoComplete={setup ? 'new-password' : 'current-password'}
                aria-describedby="hint"
              />
            </label>
            <p id="hint">Use at least 12 characters.</p>
            <label className="check">
              <input type="checkbox" checked={show} onChange={() => setShow(!show)} />
              Show password
            </label>
            <button className="primary" disabled={busy}>
              {setup ? 'Create account' : 'Sign in'}
            </button>
          </form>
        )}
        {active && (
          <>
            <section>
              <h2>
                <KeyRound size={20} aria-hidden="true" />
                Connect an MCP agent
              </h2>
              <p>Every token can read all notes and attachments, including those in Inbox and Sources. Agents can also read
                Workspace and Goals, including income, decisions, opportunities and available evidence.
                You can’t limit access to a folder or a single note.</p>
              <details>
                <summary>How to connect your client</summary>
                <ol>
                  <li>Create a separate token for each agent. Copy it once into your client’s secret store.</li>
                  <li>Add a Streamable HTTP server in the client. Use the endpoint below and select bearer
                    authentication with the saved token.</li>
                  <li>Connect and list the available tools. Look for <strong>search_notes</strong>.
                    If the connection fails, check that the client can reach this address.</li>
                </ol>
              </details>
              <code>{location.origin}/mcp</code>
              {secret ? (
                <div className="secret">
                  <h3 role="status">Token created</h3>
                  <p>Copy it now. You won’t be able to view it again.</p>
                  <code>{secret}</code>
                  <div className="actions">
                    <button
                      className="primary"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(secret);
                          setMessage('Token copied.');
                        } catch {
                          setMessage('Select and copy the token manually.');
                        }
                      }}
                    >
                      <Copy size={16} aria-hidden="true" />
                      Copy token
                    </button>
                    <button
                      onClick={() => {
                        setSecret('');
                        setMessage('');
                      }}
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={submit}>
                  <div className="fields">
                    <label>
                      Agent name
                      <input name="name" required maxLength={64} placeholder="e.g. Desktop agent" />
                    </label>
                    <label>
                      Expires in
                      <select name="days" defaultValue="30">
                        {[7, 30, 90, 365].map((n) => (
                          <option value={n} key={n}>
                            {n} days
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p>Read only by default. Enable writes only if you trust the agent to save changes directly.</p>
                  <label className="check">
                    <input type="checkbox" name="write" />
                    Also allow creating and editing notes and adding or removing files without review
                  </label>
                  <button disabled={busy} className="primary">
                    Create token
                  </button>
                </form>
              )}
            </section>
            <section>
              <h2>Agent tokens</h2>
              <AgentList
                agents={agents}
                busy={busy}
                retry={() => void run(refresh)}
                revoke={agent => {
                  if (confirm('Revoke access for ' + agent.name + '?'))
                    void run(async () => {
                      await request('revoke', { id: agent.id });
                      setSecret('');
                      await refresh();
                    });
                }}
              />
            </section>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Account />);
