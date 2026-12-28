import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Save } from '../../server/knowledge.ts';
import { notes, Rejected, type Client, type Note, type Version, type Receipt } from './client.ts';
import { Dialog } from './Diagram.tsx';
import { NoteEditor } from './NoteEditor.tsx';
import { replace, restoration, type Change } from './document.ts';

type Results = Awaited<ReturnType<Client['search']>>;
type Draft = { change: Change; reason: string; restore?: number };
type Submission = { save: Save; receipt?: Receipt };
function useRequest() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    notice: (
      <>
        {busy && <p role="status">Loading…</p>}
        {error && <p role="alert">{error}</p>}
      </>
    ),
  };
}

function PublishedAt({ value }: { value: string }) {
  const date = new Date(value);
  return <time dateTime={value}>{date.toLocaleDateString()} <span>{date.toLocaleTimeString()}</span></time>;
}

function History({
  client,
  note,
  close,
  restore,
}: {
  client: Client;
  note: Note;
  close: () => void;
  restore?: (draft: Draft) => void;
}) {
  const { run, busy, notice } = useRequest();
  const [versions, setVersions] = useState<Version[]>([]);
  const [preview, setPreview] = useState<Note>();
  useEffect(() => {
    void run(async () => setVersions(await client.history(note.id)));
  }, [note.id]);
  const change =
    versions[0]?.revision === note.revision && preview && restoration(note.markdown, preview.markdown);
  return (
    <Dialog title="History" close={close}>
      <div className="history">
        {notice}
        {versions.length > 0 && versions[0].revision !== note.revision && (
          <p role="alert">This note changed. Reopen it before restoring.</p>
        )}
        {preview ? (
          <>
            <button onClick={() => setPreview(undefined)}>All versions</button>
            <h2>Version {preview.version} · Read only</h2>
            <NoteEditor raw={preview.markdown} />
            {restore && change ? (
              <button
                className="primary"
                onClick={() =>
                  restore({
                    change,
                    restore: preview.version,
                    reason: 'Restore version ' + preview.version + ' from ' + preview.revision,
                  })
                }
              >
                Restore this version
              </button>
            ) : (
              <p>Restore unavailable. Resolve any draft first. Only eligible body changes can be restored.</p>
            )}
          </>
        ) : (
          <div className="rows">
            {versions.map((v, i) => (
              <button
                key={v.revision}
                disabled={busy || i === 0}
                onClick={() => run(async () => setPreview(await client.read(note.id, v.revision)))}
              >
                <strong>
                  Version {v.version}
                  {i === 0 ? ' · Current' : ''}
                </strong>
                {v.publication ? (
                  <>
                    <span>{v.publication.reason}</span>
                    <small>
                      <span>{v.publication.client}</span>
                      <PublishedAt value={v.publication.verifiedAt}/>
                    </small>
                  </>
                ) : (
                  <small>Attribution unavailable</small>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}

function Submit({
  client,
  note,
  draft,
  undo,
  submission,
  setSubmission,
  verified,
}: {
  client: Client;
  note: Note;
  draft: Draft;
  undo: () => void;
  submission?: Submission;
  setSubmission: (next?: Submission) => void;
  verified: (n: Note) => void;
}) {
  const { run, busy, notice } = useRequest();
  const [results, found] = useState<Results>();
  const [support, select] = useState<Note>();
  const review = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (draft.restore === undefined) return;
    // Let the history dialog release focus before revealing the review below the note.
    const frame = requestAnimationFrame(() => {
      const heading = review.current;
      if (!heading) return;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [draft.restore]);
  // Ignore responses for a draft the user has already left, including a reopened note.
  const active = useRef(true);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const { receipt } = submission ?? {};
  async function submit(save: Save) {
    setSubmission({ save });
    try {
      const receipt = await client.submit(save);
      if (active.current) setSubmission({ save, receipt });
    } catch (error) {
      // A rejected retry says nothing about the original request. Keep its exact payload.
      if (error instanceof Rejected) {
        if (active.current && !submission) setSubmission(undefined);
        throw error;
      }
      throw Error('The save may have reached Intelli. Retry the same request to recover its receipt.');
    }
  }
  const finished = receipt && ['conflict', 'revoked', 'rejected'].includes(receipt.status);
  return (
    <section className="sheet" id="publish" aria-labelledby="review-title">
      <h2 id="review-title" ref={review} tabIndex={-1}>
        {draft.restore !== undefined ? 'Restore version ' + draft.restore + ' as a new revision?' : 'Diagram draft'}
      </h2>
      {draft.restore !== undefined && (
        <p>This replaces the note body. Properties and all previous versions stay available.</p>
      )}
      {!submission && (
        <>
          <p className="requirement" id="evidence-help">
            <strong>Supporting note required.</strong> Search for and select another up-to-date note to enable{' '}
            {draft.restore !== undefined ? 'Confirm restore' : 'Save revision'}.
          </p>
          <form
            className="search evidence-search"
            onSubmit={(e) => {
              e.preventDefault();
              const query = String(new FormData(e.currentTarget).get('query'));
              select(undefined);
              found(undefined);
              void run(async () => found(await client.search(query)));
            }}
          >
            <input
              aria-label="Find supporting evidence"
              aria-describedby="evidence-help"
              placeholder="Find a note"
              name="query"
              required
              maxLength={512}
            />
            <button disabled={busy}>Find evidence</button>
          </form>
          {results && (
            <div className="rows">
              {results.items
                .filter((v) => v.id !== note.id)
                .map((v) => (
                  <button
                    key={v.id}
                    disabled={busy}
                    aria-pressed={support?.id === v.id}
                    onClick={() => {
                      select(undefined);
                      void run(async () => select(await client.read(v.id)));
                    }}
                  >
                    <strong>{v.title}</strong>
                    <small>{v.path}</small>
                  </button>
                ))}
              {!results.items.some((v) => v.id !== note.id) && <p>No supporting notes found.</p>}
              {(results.stale || results.status === 'degraded') && (
                <p role="alert">Search is incomplete or out of date.</p>
              )}
            </div>
          )}
          {support?.stale && (
            <p role="alert">This supporting note is out of date. Select an up-to-date note.</p>
          )}
          {support && (
            <details open>
              <summary>Evidence · {support.title}</summary>
              <pre>{support.markdown}</pre>
            </details>
          )}
        </>
      )}
      {notice}
      {receipt && (
        <p role="status">
          Publication status · {receipt.status}.{' '}
          {finished ? 'No change applied.' : 'Waiting for verified readback.'}
        </p>
      )}
      <footer className={!submission ? 'review-actions' : undefined}>
        {(!submission || finished) && (
          <button disabled={busy} onClick={undo}>
            {draft.restore ? 'Cancel restore' : 'Undo'}
          </button>
        )}
        {!submission && (
          <button
            disabled={busy || !support || support.stale}
            aria-describedby="evidence-help"
            className="primary"
            onClick={() =>
              run(async () => {
                const save = await client.prepare(note, draft.change, draft.reason, support!);
                if (active.current) await submit(save);
              })
            }
          >
            {draft.restore ? 'Confirm restore' : 'Save revision'}
          </button>
        )}
        {submission && !receipt && (
          <button className="primary" disabled={busy} onClick={() => run(() => submit(submission.save))}>
            Retry identical request
          </button>
        )}
        {submission && receipt && !finished && (
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const result = await client.check(note, submission.save, receipt.id);
                if (!active.current) return;
                if (result.current) verified(result.current);
                else setSubmission({ ...submission, receipt: result.receipt });
              })
            }
          >
            Check publication
          </button>
        )}
      </footer>
    </section>
  );
}

export function Knowledge({ token, logout }: { token: string; logout: () => void }) {
  const [locked, lock] = useState(false);
  const [client] = useState(() => notes(token, () => lock(true)));
  const [submission, setSubmission] = useState<Submission>();
  const [note, open] = useState<Note>();
  const [draft, setDraft] = useState<Draft>();
  function edit(next?: Draft) {
    setSubmission(undefined);
    setDraft(next);
  }
  const [history, show] = useState(false);
  const [results, found] = useState<Results>();
  const [message, announce] = useState('');
  const { busy, run, notice } = useRequest();
  useEffect(() => {
    if (!draft) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft]);
  if (locked)
    return (
      <>
        <header>
          <h1>Session locked</h1>
        </header>
        <p role="alert" id="recovery-help">
          Note access is unavailable.{' '}
          {draft
            ? 'Your draft is still in memory. Restore access and use the same credential.'
            : 'Sign out to use another credential.'}
        </p>
        {draft && note && (
          <form
            className="access"
            onSubmit={(e) => {
              e.preventDefault();
              const candidate = String(new FormData(e.currentTarget).get('token')).trim();
              e.currentTarget.reset();
              void run(async () => {
                if (candidate !== token) throw Error('Use the original credential to recover this draft.');
                const original = await client.read(note.id, note.revision);
                if (
                  original.id !== note.id ||
                  original.revision !== note.revision ||
                  original.markdown !== note.markdown
                )
                  throw Error('The original note is unavailable.');
                found(undefined);
                show(false);
                lock(false);
              });
            }}
          >
            <label>
              Original credential
              <input
                type="password"
                autoComplete="off"
                name="token"
                aria-describedby="recovery-help"
                required
              />
            </label>
            <button className="primary" disabled={busy}>Resume draft</button>
          </form>
        )}
        {notice}
        <button
          onClick={() => {
            if (!draft || confirm('Discard the draft and sign out? Submitted requests may still publish.'))
              logout();
          }}
        >
          Sign out
        </button>
      </>
    );
  const eligible =
    note && !note.stale && !note.conflicting && /^(wiki|areas|projects|people)\/.+\.md$/.test(note.path);
  const leave = () => !draft || confirm('Leave this draft? Submitted requests may still publish.');
  return (
    <>
      <header>
        <h1>{note?.title ?? 'Knowledge Base'}</h1>
        <button
          onClick={() => {
            if (leave()) logout();
          }}
        >
          Sign out
        </button>
      </header>
      {notice}
      {note ? (
        <>
          <p className="subtitle">
            {note.path} · Version {note.version}
          </p>
          <div className="bar">
            <button
              onClick={() => {
                if (leave()) {
                  edit(undefined);
                  open(undefined);
                  announce('');
                }
              }}
            >
              All notes
            </button>
            <button onClick={() => show(true)}>History</button>
          </div>
          {!eligible && <p>{note.stale ? 'Collection is out of date. ' : ''}Read only</p>}
          <p role="status">{message}</p>
          {draft && (
            <p className="subtitle">
              Unsaved draft · <a href="#publish">Review change</a>
            </p>
          )}
          <NoteEditor
            raw={draft ? replace(note.markdown, draft.change) : note.markdown}
            onEdit={
              eligible && !draft
                ? (change) => {
                    announce('');
                    edit({ change, reason: 'Correct diagram labels' });
                  }
                : undefined
            }
          />
          {draft && (
            <Submit
              client={client}
              note={note}
              draft={draft}
              submission={submission}
              setSubmission={setSubmission}
              undo={() => edit(undefined)}
              verified={(current) => {
                open(current);
                edit(undefined);
                announce('Verified version ' + current.version);
              }}
            />
          )}
          {history && (
            <History
              client={client}
              note={note}
              close={() => show(false)}
              restore={
                eligible && !draft
                  ? (d) => {
                      edit(d);
                      show(false);
                    }
                  : undefined
              }
            />
          )}
        </>
      ) : (
        <>
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              const q = String(new FormData(e.currentTarget).get('q'));
              found(undefined);
              void run(async () => found(await client.search(q)));
            }}
          >
            <input aria-label="Search notes" name="q" required maxLength={512} placeholder="Find notes" />
            <button className="primary" disabled={busy}>
              Search
            </button>
          </form>
          {results && (
            <div className="rows">
              {(results.stale || results.status === 'degraded') && (
                <p role="alert">Search is incomplete or out of date.</p>
              )}
              {!results.items.length && <p>No matching notes.</p>}
              {results.items.map((v) => (
                <button
                  key={v.id}
                  disabled={busy}
                  onClick={() => run(async () => open(await client.read(v.id)))}
                >
                  <strong>{v.title}</strong>
                  <small>{v.path}</small>
                </button>
              ))}
              {results.nextCursor && <p>More matches available. Narrow your search.</p>}
            </div>
          )}
        </>
      )}
    </>
  );
}
