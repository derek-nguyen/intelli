import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileText, Paperclip, Trash2 } from 'lucide-react';
import type { listAttachments } from '../../../server/attachments.ts';

type Inventory = Awaited<ReturnType<typeof listAttachments>>;
type Attachment = Inventory['files'][number];
const size = (n: number) =>
  n < 1024
    ? n + ' B'
    : n < 1048576
      ? Math.ceil(n / 1024) + ' KiB'
      : Number((n / 1048576).toFixed(1)) + ' MiB';

export function AttachmentRow({
  file,
  base,
  busy,
  onRemove,
}: {
  file: Attachment;
  base?: string;
  busy?: boolean;
  onRemove?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const preview = base + '/preview/' + file.id;
  const image = file.mime.startsWith('image/');
  const supported = image || file.mime === 'application/pdf';
  return (
    <li className="attachment">
      <div className="file-line">
        <FileText size={18} aria-hidden="true" />
        <div>
          <strong>{file.name}</strong>
          <small>
            {size(file.size)} · {new Date(file.created).toLocaleDateString()} · {file.sha256.slice(0, 8)}
          </small>
        </div>
        {onRemove && (
          <button type="button" aria-label={'Remove ' + file.name} disabled={busy} onClick={onRemove}>
            <Trash2 size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {base && (
        <div className="file-tools">
          {supported && (
            <button
              type="button"
              aria-expanded={open}
              aria-label={(open ? 'Hide ' : 'Preview ') + file.name}
              onClick={() => {
                setFailed(false);
                setOpen(!open);
              }}
            >
              {open ? 'Hide preview' : 'Preview'}
            </button>
          )}
          <a href={base + '/download/' + file.id} download aria-label={'Download ' + file.name}>
            <Download size={15} aria-hidden="true" />
            Download
          </a>
        </div>
      )}
      {open &&
        (failed ? (
          <p role="alert">Preview unavailable. Try downloading the original.</p>
        ) : image ? (
          <img src={preview} alt={file.name} onError={() => setFailed(true)} />
        ) : (
          <iframe title={file.name} src={preview} referrerPolicy="no-referrer" />
        ))}
    </li>
  );
}

type Pending =
  { requestId: string; version: number; file: File } | { requestId: string; version: number; remove: string };

export function Attachments({
  noteId,
  deny,
  panel,
}: {
  noteId: string;
  deny: () => void;
  panel: React.RefObject<HTMLElement | null>;
}) {
  const base = '/attachments/' + noteId;
  const [data, setData] = useState<Inventory>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState<Pending>();
  const picker = useRef<HTMLInputElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    try {
      const response = await fetch(base, { cache: 'no-store' });
      if (current !== generation.current) return;
      if (response.status === 401 || response.status === 403) return deny();
      if (!response.ok) throw Error();
      const result: Inventory = await response.json();
      if (current === generation.current) setData(result);
    } catch {
      if (current === generation.current) {
        setData(undefined);
        setError('Attachments unavailable. Check access and try again.');
      }
    }
  }, [base, deny]);
  useEffect(() => {
    void refresh();
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      generation.current++;
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);

  async function submit(action: Pending) {
    setBusy('file' in action ? 'Uploading ' + action.file.name + '…' : 'Removing attachment…');
    setError('');
    setRetry(undefined);
    try {
      const response =
        'file' in action
          ? await fetch(base + '/upload', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/octet-stream',
                'X-Request-Id': action.requestId,
                'X-File-Name': encodeURIComponent(action.file.name),
                'X-Set-Version': String(action.version),
              },
              body: action.file,
            })
          : await fetch(base + '/remove', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                attachmentId: action.remove,
                expectedVersion: action.version,
                requestId: action.requestId,
              }),
            });
      if (response.status === 401 || response.status === 403) return deny();
      if (response.status === 409) setError('The file list changed. Review the latest files and try again.');
      else if (response.status === 413)
        setError('Attachment limit reached. Remove a file or choose a smaller one.');
      else if (response.status === 400) setError('Check the filename and file size.');
      else if (!response.ok) throw Error();
      await refresh();
    } catch {
      setError('Could not confirm the change. Retry to check it safely.');
      setRetry(action);
    } finally {
      setBusy('');
      requestAnimationFrame(() => add.current?.focus({ preventScroll: true }));
    }
  }

  function choose(file?: File) {
    if (!file || !data) return;
    setRetry(undefined);
    if (data.files.length >= data.countLimit)
      return setError(
        'Remove a file before adding another. The limit is ' + data.countLimit + ' files per note.',
      );
    if (!file.size || file.size > data.fileLimit)
      return setError('Choose a non-empty file up to ' + size(data.fileLimit) + '.');
    if (data.files.reduce((n, f) => n + f.size, file.size) > data.noteLimit)
      return setError('This file would exceed ' + size(data.noteLimit) + ' for the note.');
    void submit({ file, version: data.version, requestId: crypto.randomUUID() });
  }

  return (
    <section ref={panel} tabIndex={-1} className="note-files" aria-label="Attachments" aria-busy={!!busy}>
      <div className="file-heading">
        <h3>Attachments{data && !!data.files.length && ' (' + data.files.length + ')'}</h3>
        <input
          hidden
          type="file"
          ref={picker}
          aria-label="Choose attachment"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" ref={add} disabled={!data || !!busy} onClick={() => picker.current?.click()}>
          <Paperclip size={16} aria-hidden="true" />
          Add file
        </button>
      </div>
      {data && (
        <small>
          Up to {size(data.fileLimit)} per file · {size(data.noteLimit)} per note
        </small>
      )}
      <div role="status">{busy || (!data && !error ? 'Loading attachments…' : '')}</div>
      {error && (
        <div role="alert">
          {error}
          {(retry || !data) && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                if (retry) void submit(retry);
                else {
                  setError('');
                  void refresh();
                }
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {data && data.files.length > 0 && (
        <>
          <ul>
            {data.files.map((file) => (
              <AttachmentRow
                key={file.id}
                file={file}
                base={base}
                busy={!!busy}
                onRemove={() => {
                  if (
                    window.confirm(
                      'Remove “' + file.name + '” (' + file.sha256.slice(0, 8) + ') from this note?',
                    )
                  )
                    void submit({ remove: file.id, version: data.version, requestId: crypto.randomUUID() });
                }}
              />
            ))}
          </ul>
          <a className="library-action" href={base + '/bundle'} download>
            <Download size={16} aria-hidden="true" />
            Download note and files (.zip)
          </a>
        </>
      )}
    </section>
  );
}
