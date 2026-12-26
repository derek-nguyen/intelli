import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Workspace } from './Workspace.tsx';
import { notes, type Client } from '../notes/client.ts';
import { Knowledge } from '../notes/Knowledge.tsx';

function App() {
  const [client, setClient] = useState<Client>();
  const [error, setError] = useState('');
  return (
    <Workspace
      label="Private session"
      navigation={
        <>
          <h2>Local workspace</h2>
          <a href="/">Goals</a>
          <a aria-current="page" href="/knowledge">
            Knowledge Base
          </a>
        </>
      }
    >
      <div className="kb">
        {client ? (
          <Knowledge client={client} logout={() => setClient(undefined)} />
        ) : (
          <>
            <h1>Knowledge Base</h1>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const token = String(new FormData(e.currentTarget).get('token')).trim();
                setError('');
                setClient(
                  notes(token, () => {
                    setClient(undefined);
                    setError('Sign in with a valid Knowledge Base credential.');
                  })
                );
              }}
            >
              <label>
                Knowledge Base token
                <input type="password" autoComplete="off" name="token" required />
              </label>
              <p className="subtitle">
                Use a local client with note access. Signing out clears this session.
              </p>
              {error && <p role="alert">{error}</p>}
              <footer>
                <button className="primary">Continue</button>
              </footer>
            </form>
          </>
        )}
      </div>
    </Workspace>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
