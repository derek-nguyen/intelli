import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Save } from '../../../server/knowledge.ts';
import { notes, Rejected, type Client, type Note, type Version, type Receipt, type RecentNotes } from './client.ts';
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
              {results.stale || results.status === 'degraded' ? (
                <p role="alert">Search is incomplete or out of date.</p>
              ) : !results.items.some((v) => v.id !== note.id) && (
                <p>{results.nextCursor ? 'More matches available. Narrow your search.' : 'No supporting notes found.'}</p>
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

type ReturnPoint = { query: string; id: string; top: number };
type BrowseRow = { id: string; title: string; path: string; recorded?: string };

type RecentMode = 'browse' | 'published' | 'reader' | 'locked';

function useRecent(client: Client, mode: RecentMode) {
  const enabled = mode === 'browse' || mode === 'published';
  const [data, setData] = useState<RecentNotes>();
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [failed, fail] = useState(false);
  const pending = useRef<AbortController | null>(null);
  function cancel() {
    pending.current?.abort();
    pending.current = null;
  }
  function load() {
    if (!enabled || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    fail(false);
    setData(undefined);
    void client.recent(request.signal).then(
      (next) => {
        if (request.signal.aborted) return;
        pending.current = null;
        setCheckedAt(next.checkedAt);
        // Publication refreshes must not supply rows for a subsequent browse entry.
        if (mode === 'browse') setData(next);
      },
      () => {
        if (request.signal.aborted) return;
        pending.current = null;
        if (mode === 'browse') fail(true);
      }
    );
  }
  useLayoutEffect(() => {
    // Entering browse is a new read even when publication just refreshed metadata.
    if (enabled) load();
    else {
      setData(undefined);
      fail(false);
    }
    if (mode === 'locked') setCheckedAt(null);
    return cancel;
  }, [client, mode]);
  return { data, checkedAt, failed, load, cancel };
}

function Landing({ client, recent, back, open }: {
  client: Client;
  recent: ReturnType<typeof useRecent>;
  back: ReturnPoint | undefined;
  open: (note: Note, point: ReturnPoint) => void;
}) {
  const [query, setQuery] = useState(back?.query ?? '');
  const [result, setResult] = useState<Results>();
  const [failed, fail] = useState(false);
  const [opening, setOpening] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const restore = useRef(back);
  const focused = useRef<string | undefined>(undefined);
  const composing = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<AbortController | null>(null);
  const reading = useRef<AbortController | null>(null);
  const term = query.trim();
  const { data } = recent;
  const fresh = data && !data.stale ? data.items.slice(0, 20) : [];
  const needle = term.toLowerCase();
  const rows: BrowseRow[] = !term ? fresh : result
    ? result.stale ? [] : result.items.map(({ id, title, path }) => ({ id, title, path }))
    : fresh.filter(({ title, path }) =>
        title.toLowerCase().includes(needle) || path.toLowerCase().includes(needle));

  function cancelSearch() {
    window.clearTimeout(timer.current);
    pending.current?.abort();
    pending.current = null;
  }
  function search(value: string) {
    window.clearTimeout(timer.current);
    const q = value.trim();
    if (!q || composing.current || pending.current || reading.current) return;
    const request = new AbortController();
    pending.current = request;
    fail(false);
    setResult(undefined);
    void client.browse(q, request.signal).then(
      (next) => {
        if (request.signal.aborted) return;
        pending.current = null;
        const active = document.activeElement;
        if (active instanceof HTMLElement && list.current?.contains(active))
          focused.current = active.dataset.noteId;
        setResult(next);
      },
      () => {
        if (request.signal.aborted) return;
        pending.current = null;
        fail(true);
      }
    );
  }
  function change(value: string) {
    cancelSearch();
    restore.current = undefined;
    focused.current = undefined;
    setQuery(value);
    setResult(undefined);
    fail(false);
    setUnavailable(false);
    if (value.trim() && !composing.current)
      timer.current = window.setTimeout(() => search(value), 300);
  }
  useLayoutEffect(() => {
    if (back?.query.trim()) search(back.query);
    return () => {
      cancelSearch();
      reading.current?.abort();
    };
  }, []);
  useLayoutEffect(() => {
    const point = restore.current;
    // A failed search falls back to recent matches, which may still be loading.
    const waiting = term && !failed ? !result : !data && !recent.failed;
    if (point && waiting) return;
    const id = point?.id ?? focused.current;
    if (!id) return;
    restore.current = undefined;
    focused.current = undefined;
    const row = Array.from(list.current?.querySelectorAll('button') ?? [])
      .find((button) => button.dataset.noteId === id);
    if (!row) {
      (point ? heading.current : input.current)?.focus();
      return;
    }
    // React can retain DOM focus as higher-ranked rows move this button offscreen.
    row.focus({ preventScroll: true });
    if (point) window.scrollBy({ top: row.getBoundingClientRect().top - point.top, behavior: 'instant' });
    // The saved position may be outside a shorter viewport after rotation.
    row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [data, recent.failed, result, failed, term]);

  async function read(id: string, button: HTMLButtonElement) {
    if (reading.current) return;
    const point = { id, query, top: button.getBoundingClientRect().top };
    cancelSearch();
    recent.cancel();
    const request = new AbortController();
    reading.current = request;
    setOpening(true);
    setUnavailable(false);
    try {
      const note = await client.read(id, undefined, request.signal);
      if (request.signal.aborted) return;
      if (note.id !== id) throw Error('Note unavailable.');
      open(note, point);
    } catch {
      if (request.signal.aborted) return;
      reading.current = null;
      setOpening(false);
      setUnavailable(true);
      if (!data && !recent.failed) recent.load();
      if (term && !result && !failed) search(query);
    }
  }
  const warning = term
    ? failed ? 'Couldn’t search all notes.'
      : result?.stale ? 'Search results are out of date.'
      : result?.status === 'degraded' ? 'Search is incomplete.' : ''
    : recent.failed ? 'Couldn’t load recent notes.'
      : data?.stale ? 'Recent notes are out of date.' : '';
  const status = opening ? 'Loading note…' : term
    ? !result ? failed ? '' : 'Searching all notes…'
      : result.stale ? '' : rows.length ? `${rows.length} ${rows.length === 1 ? 'note' : 'notes'} found.`
      : warning || result.nextCursor ? '' : 'No notes found. Try another term or clear your search.'
    : warning ? '' : !data ? 'Loading recent notes…' : rows.length ? ''
      : 'No recent notes yet. Notes will appear here when they change. Search above to find other notes.';
  return (
    <section
      className="landing"
      aria-labelledby="browse-heading"
      onFocusCapture={() => {
        // A fresh keyboard choice takes precedence over the saved return point.
        restore.current = undefined;
      }}
    >
      <label htmlFor="note-query">Find notes</label>
      <form className="search" onSubmit={(event) => {
        event.preventDefault();
        search(query);
      }}>
        <div className="query-field">
          <input id="note-query" ref={input} aria-label="Search notes" name="q" maxLength={512}
            placeholder="Find notes" autoComplete="off" value={query} disabled={opening}
            onChange={(event) => change(event.currentTarget.value)}
            onCompositionStart={() => {
              composing.current = true;
              cancelSearch();
            }}
            onCompositionEnd={(event) => {
              composing.current = false;
              change(event.currentTarget.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (composing.current || event.nativeEvent.isComposing))
                event.preventDefault();
            }} />
          {query && <button type="button" aria-label="Clear search" disabled={opening} onClick={() => {
            composing.current = false;
            change('');
            input.current?.focus();
          }}>×</button>}
        </div>
        <button className="primary" disabled={opening}>Search</button>
      </form>
      <h2 id="browse-heading" tabIndex={-1} ref={heading}>
        {!term ? 'Recent notes' : result ? 'Search results' : 'Recent matches'}
      </h2>
      <p role="status">{status}</p>
      {unavailable && <p role="alert">This note is unavailable. Try opening it again.</p>}
      {warning && <div className="browse-warning">
        <p role="alert">
          {warning}
          {!term && recent.checkedAt && <> Last checked <PublishedAt value={recent.checkedAt} />.</>}
        </p>
        <button disabled={opening} onClick={() => {
          if (term) search(query);
          else recent.load();
        }}>Retry</button>
      </div>}
      <ul className="rows" ref={list}>
        {rows.map(({ id, title, path, recorded }) => (
          <li key={id}>
            <button data-note-id={id} disabled={opening} onClick={(event) => void read(id, event.currentTarget)}>
              <strong>{title}</strong>
              <small>{path}</small>
              {recorded && <time dateTime={recorded} aria-label={new Date(recorded).toLocaleString()}>
                {new Date(recorded).toLocaleDateString()}
              </time>}
            </button>
          </li>
        ))}
      </ul>
      {term && result && !result.stale && result.nextCursor && <p>More matches available. Narrow your search.</p>}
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
  const [back, setBack] = useState<ReturnPoint>();
  const [message, announce] = useState('');
  const recent = useRecent(client, locked ? 'locked' : !note ? 'browse' : message ? 'published' : 'reader');
  useLayoutEffect(() => {
    if (locked) setBack(undefined);
  }, [locked]);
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
                      announce('');
                      edit(d);
                      show(false);
                    }
                  : undefined
              }
            />
          )}
        </>
      ) : (
        <Landing client={client} recent={recent} back={back} open={(current, point) => {
          setBack(point);
          open(current);
        }} />
      )}
    </>
  );
}
