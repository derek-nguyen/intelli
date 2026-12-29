import { useId, useRef, useState, useLayoutEffect, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, GitFork, Workflow, Network, Pencil, X } from 'lucide-react';
import { type Kind, type DiagramData, valid, presets, mermaid } from './codec.ts';

export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Close while still connected so the browser restores focus to the opener.
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="kb"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label="Close" onClick={close}>
          <X size={17} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
const icons = { Flow: Workflow, Decision: GitFork, Hierarchy: Network };
function label(kind: Kind, i: number) {
  if (kind === 'Flow') return 'Step ' + (i + 1);
  if (kind === 'Decision') return ['Question', 'Yes', 'No'][i];
  return i === 0 ? 'Parent' : 'Branch ' + i;
}
function Drawing({ data: { kind, labels } }: { data: DiagramData }) {
  const box = (i: number) => <span className={'box b' + i}>{labels[i] || label(kind, i)}</span>;
  if (kind === 'Flow')
    return (
      <div className={'flow ' + (labels.length > 3 ? 'long' : '')}>
        {labels.map((_, i) => (
          <div className="stage" key={i}>
            {i > 0 && (
              <>
                <ArrowRight aria-hidden="true" />
                <ArrowDown aria-hidden="true" />
              </>
            )}
            {box(i)}
          </div>
        ))}
      </div>
    );
  return (
    <div className="tree">
      <div className="parent">{box(0)}</div>
      <div className="branches">
        {labels.slice(1).map((_, i) => (
          <div className="branch" key={i}>
            {kind === 'Decision' && <small>{i ? 'No' : 'Yes'}</small>}
            {box(i + 1)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Diagram({ data, edit }: { data: DiagramData; edit?: (next: DiagramData) => void }) {
  const [draft, setDraft] = useState<DiagramData>();
  const canApply =
    draft !== undefined &&
    valid(draft) &&
    draft.labels.some((value, i) => value !== data.labels[i]);
  const descriptionId = useId();
  const Icon = icons[data.kind];
  const description = data.labels.map((s, i) => label(data.kind, i) + ' ' + s).join(', ');
  const picture = (
    <>
      <span className="diagram-head">
        <Icon />
        {data.kind}
        {edit && (
          <span>
            <Pencil />
            Edit
          </span>
        )}
      </span>
      <Drawing data={data} />
    </>
  );
  return (
    <div className="diagram-node">
      {edit ? (
        <button
          type="button"
          className="drawing"
          aria-describedby={descriptionId}
          onClick={() => setDraft(data)}
        >
          {picture}
        </button>
      ) : (
        <div className="drawing" role="img" aria-label={data.kind + ' diagram, ' + description}>
          {picture}
        </div>
      )}
      {edit && <span hidden id={descriptionId}>{description}</span>}
      {draft && edit && (
        <Dialog title="Edit diagram" close={() => setDraft(undefined)}>
          <form
            className="builder"
            onSubmit={(e) => {
              e.preventDefault();
              if (canApply) {
                edit(draft);
                setDraft(undefined);
              }
            }}
          >
            <div className="drawing">
              <Drawing data={draft} />
            </div>
            {draft.labels.map((s, i) => (
              <label key={i}>
                {label(draft.kind, i)}
                <textarea
                  aria-label={label(draft.kind, i)}
                  rows={2}
                  required
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }}
                  maxLength={60}
                  value={s}
                  onChange={(e) =>
                    setDraft({ ...draft, labels: draft.labels.map((v, j) => (j === i ? e.target.value.replace(/[\r\n]/g, '') : v)) })
                  }
                />
              </label>
            ))}
            <footer>
              <button type="button" onClick={() => setDraft(undefined)}>
                Cancel
              </button>
              <button className="primary" disabled={!canApply}>
                Apply to draft
              </button>
            </footer>
          </form>
        </Dialog>
      )}
    </div>
  );
}

export function DiagramExample({ kind = 'Decision' }: { kind?: Kind }) {
  const [draft, setDraft] = useState<DiagramData>();
  const data = draft ?? { kind, labels: presets[kind] };
  return (
    <div className="kb">
      <Diagram data={data} edit={setDraft} />
      {draft && <button onClick={() => setDraft(undefined)}>Undo</button>}
      <details>
        <summary>Markdown source</summary>
        <pre>{mermaid(data)}</pre>
      </details>
    </div>
  );
}
