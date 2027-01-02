import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { BookOpen, Copy, KeyRound } from 'lucide-react';
import { Brand } from '../Workspace';

type State = 'setup' | 'login' | 'active';
type Agent = { id: string; name: string; writable: boolean; expires_at: string };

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
  const [agents, setAgents] = useState<Agent[]>([]);
  const [secret, setSecret] = useState('');
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const setup = state === 'setup',
    active = state === 'active';
  const title = active ? 'Settings' : setup ? 'Create your owner account' : 'Sign in to Intelli';
  const refresh = async () => setAgents(await request('tokens'));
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
      <header>
        <Brand />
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
      </header>
      <main className={active ? 'settings' : 'signin'}>
        {active && (
          <a href="/knowledge/">
            <BookOpen size={18} aria-hidden="true" />
            Knowledge Base
          </a>
        )}
        {state && <h1>{title}</h1>}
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
              <p>Use this Streamable HTTP endpoint and a separate bearer token for each agent.</p>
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
                  <p>Agents can read your workspace, notes and attachments.</p>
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
              {!agents.length && <p>No tokens yet.</p>}
              {agents.map((agent) => (
                <div className="agent" key={agent.id}>
                  <div>
                    <h3>{agent.name}</h3>
                    <p>
                      {agent.writable ? 'Read and edit notes and attachments' : 'Read only'} ·{' '}
                      {Date.parse(agent.expires_at) > Date.now() ? 'Expires' : 'Expired'}{' '}
                      {new Date(agent.expires_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    disabled={busy}
                    aria-label={'Revoke ' + agent.name}
                    onClick={() => {
                      if (confirm('Revoke access for ' + agent.name + '?'))
                        void run(async () => {
                          await request('revoke', { id: agent.id });
                          setSecret('');
                          await refresh();
                        });
                    }}
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Account />);
