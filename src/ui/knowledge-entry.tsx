import { BookOpen, Target } from 'lucide-react';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Workspace } from './Workspace.tsx';
import { Knowledge } from '../notes/Knowledge.tsx';

function App() {
  const [session, setSession] = useState('');
  return (
    <Workspace
      label="Private session"
      navigation={
        <>
          <h2>Local workspace</h2>
          <a href="/"><Target aria-hidden="true"/>Goals</a>
          <a aria-current="page" href="/knowledge">
            <BookOpen aria-hidden="true"/>Knowledge Base
          </a>
        </>
      }
    >
      <div className="kb reading">
        {session ? (
          <Knowledge token={session} logout={() => setSession('')} />
        ) : (
          <>
            <header>
              <h1>Knowledge Base</h1>
            </header>
            <form
              className="access"
              onSubmit={(e) => {
                e.preventDefault();
                const token = String(new FormData(e.currentTarget).get('token')).trim();
                setSession(token);
              }}
            >
              <label>
                Knowledge Base token
                <input
                  type="password"
                  autoComplete="off"
                  name="token"
                  aria-describedby="access-help"
                  required
                />
              </label>
              <p className="subtitle" id="access-help">
                Use a local client with note access. Signing out clears this session.
              </p>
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
