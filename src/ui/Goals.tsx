import { useState, type FormEvent, type ReactNode } from 'react';
import { Panel, Workspace } from './Workspace';
import type { Action, Change, Event } from '../../server/contracts.ts';
import type { GoalView } from '../../server/queries.ts';

export interface GoalsData {
  goals: GoalView[];
  pending: Event[];
  history: Event[];
}
export interface Props {
  data?: GoalsData;
  signedIn: boolean;
  busy: boolean;
  message?: string;
  error?: string;
  login: (token: string) => void;
  reload: () => void;
  logout: () => void;
  save: (action: Action, payload: Record<string, unknown>) => void;
}
const number = (value: number) => value.toLocaleString('en-US');
const date = () => new Date().toISOString().slice(0, 10);
function submit(handler: (get: (name: string) => string, button: string) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    handler((name) => String(fields.get(name) ?? '').trim(), button?.value ?? '');
  };
}

function Entry({
  label,
  name,
  type = 'text',
  optional,
  initial,
  children,
}: {
  label: string;
  name: string;
  type?: string;
  optional?: boolean;
  initial?: string;
  children?: ReactNode;
}) {
  return (
    <label>
      {label}
      {children ?? (
        <input
          name={name}
          type={type}
          required={!optional}
          defaultValue={initial}
          maxLength={200}
          min={type === 'number' ? 0 : undefined}
          max={type === 'date' ? date() : undefined}
          pattern={name === 'period' ? '[0-9]{4}(-(0[1-9]|1[0-2]))?' : undefined}
        />
      )}
    </label>
  );
}

function describe(change: Change) {
  switch (change.action) {
    case 'create_goal':
      return change.label + ' · ' + change.unit;
    case 'record_progress':
      return (
        number(change.value) +
        ' ' +
        change.unit +
        ' · ' +
        change.period +
        ' · ' +
        change.observedOn +
        ' · ' +
        change.source
      );
    case 'set_milestone':
      return [
        change.tier,
        number(change.value) + ' ' + change.unit,
        change.window,
        change.deadline && 'Due ' + change.deadline,
      ]
        .filter(Boolean)
        .join(' · ');
  }
}
function comparison(goal: GoalView | undefined, change: Change) {
  if (!goal || change.action === 'create_goal') return 'New goal';
  const previous =
    change.action === 'set_milestone'
      ? goal.milestones.find((m) => m.label === change.tier)
      : goal.recent.find((r) => r.period === change.period);
  return previous?.value == null ? 'No matching value' : number(previous.value) + ' ' + goal.unit;
}

export function ReviewRequest({
  proposal,
  goal,
  save,
  busy,
}: {
  proposal: Event;
  goal?: GoalView;
  save: Props['save'];
  busy: boolean;
}) {
  const stale = !!goal && proposal.expectedVersion !== goal.version;
  return (
    <div className="request">
      <h3>
        {goal?.label ?? 'Create a goal'} · {proposal.client}
      </h3>
      <div className="compare">
        <div>
          <small>Current</small>
          <b>{comparison(goal, proposal.change)}</b>
        </div>
        <div>
          <small>Proposed</small>
          <b>{describe(proposal.change)}</b>
        </div>
      </div>
      <p>{proposal.reason}</p>
      {!!proposal.evidenceIds.length && <p>Evidence · {proposal.evidenceIds.join(', ')}</p>}
      {stale && <p className="warning">The goal changed. Reject this suggestion and request a fresh one.</p>}
      <form
        onSubmit={submit((get, button) => {
          if (button === 'approve_change' || button === 'reject_change')
            save(button, {
              proposalId: proposal.proposalId,
              expectedVersion: proposal.expectedVersion,
              reason: get('reason'),
            });
        })}
      >
        <Entry name="reason" label="Review reason" />
        <button className="primary" disabled={busy || stale} value="approve_change">
          Approve
        </button>
        <button disabled={busy} value="reject_change">
          Reject
        </button>
      </form>
    </div>
  );
}

function GoalDetails({ goal, save, busy }: { goal: GoalView; save: Props['save']; busy: boolean }) {
  const [period, setPeriod] = useState(goal.latest?.period ?? date().slice(0, 4));
  const report = goal.recent.find((r) => r.period === period);
  const base = { goalId: goal.id, unit: goal.unit, metricId: goal.metricId, expectedVersion: goal.version };
  const amounts = ['minimum', 'target', 'aspiration'];
  return (
    <>
      <section className="group" id="progress">
        <div className="heading">
          <h2>{goal.label}</h2>
          <label className="field">
            Period{' '}
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              {[...new Set([period, ...goal.recent.map((r) => r.period)])].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="measurement">
          <small>Reported progress · {period}</small>
          <strong>{report?.value == null ? 'Unknown' : number(report.value) + ' ' + goal.unit}</strong>
          <p className="subtitle">
            {report
              ? report.source + ' · ' + report.effective + ' · ' + report.client
              : 'No measurement for this period'}
          </p>
          <p className="subtitle">Reports leave verified income unchanged.</p>
        </div>
        {amounts.map((label) => {
          const target = goal.milestones.find((m) => m.label === label);
          const delta = report?.value != null && target ? target.value - report.value : null;
          return (
            <div className="tier" key={label}>
              <div>
                <b>{label === 'aspiration' ? 'Aspirational' : label[0].toUpperCase() + label.slice(1)}</b>
                {target?.window && <small>Planning window · {target.window}</small>}
                {target?.deadline && <small>Deadline · {target.deadline}</small>}
              </div>
              <div>
                {target ? number(target.value) + ' ' + goal.unit : 'Not set'}
                {target && (
                  <small>
                    {delta === null
                      ? 'Gap unknown'
                      : delta === 0
                        ? 'Reached'
                        : number(Math.abs(delta)) + (delta > 0 ? ' short' : ' above')}
                  </small>
                )}
              </div>
            </div>
          );
        })}
      </section>
      <section className="editors">
        <details className="group">
          <summary>Record progress</summary>
          <form
            onSubmit={submit((get) =>
              save('record_progress', {
                ...base,
                value: Number(get('value')),
                period: get('period'),
                observedOn: get('observedOn'),
                source: get('source'),
              })
            )}
          >
            <Entry name="value" label={'Amount (' + goal.unit + ')'} type="number" />
            <Entry name="period" label="Period (YYYY or YYYY-MM)" initial={period} />
            <Entry name="observedOn" label="Observation date" type="date" initial={date()} />
            <Entry name="source" label="Source" />
            <button className="primary" disabled={busy}>
              Save report
            </button>
          </form>
        </details>
        <details className="group">
          <summary>Set milestone</summary>
          <form
            onSubmit={submit((get) =>
              save('set_milestone', {
                ...base,
                value: Number(get('value')),
                tier: get('tier'),
                window: get('window') || undefined,
                deadline: get('deadline') || undefined,
              })
            )}
          >
            <Entry name="tier" label="Tier">
              <select aria-label="Tier" name="tier">
                {amounts.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Entry>
            <Entry name="value" label={'Milestone (' + goal.unit + ')'} type="number" />
            <Entry name="window" label="Planning window (optional)" optional />
            <Entry name="deadline" label="Deadline (optional)">
              <input type="date" name="deadline" />
            </Entry>
            <button disabled={busy} className="primary">
              Save milestone
            </button>
          </form>
        </details>
      </section>
    </>
  );
}

export function Goals({ data, signedIn, busy, message, error, login, reload, logout, save }: Props) {
  const [selected, setSelected] = useState('');
  const goal = data?.goals.find((g) => g.id === selected) ?? data?.goals[0];
  const nav = (
    <>
      <h2>Workspace</h2>
      <a aria-current="page" href="#goals">
        Goals
      </a>
      {data && (
        <>
          <a href="#requests">
            Review requests <span className="count">{data.pending.length}</span>
          </a>
          <a href="#history">Decision history</a>
        </>
      )}
    </>
  );
  return (
    <Workspace navigation={nav}>
      <div className="goals" id="goals">
        <header className="page-bar">
          <div>
            <h1>Goals</h1>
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
            <form onSubmit={submit((get) => login(get('token')))}>
              <label>
                Reviewer token
                <input name="token" type="password" autoComplete="off" required />
              </label>
              <button className="primary">Sign in</button>
            </form>
          </Panel>
        )}
        {data && (
          <>
            <div className="controls">
              {goal ? (
                <label className="field">
                  Goal{' '}
                  <select aria-label="Goal" value={goal.id} onChange={(e) => setSelected(e.target.value)}>
                    {data.goals.map((g) => (
                      <option value={g.id} key={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>No goals yet. Create one to start tracking progress.</p>
              )}
              <details className="group" key={data.goals.length}>
                <summary>Create goal</summary>
                <form
                  onSubmit={submit((get) =>
                    save('create_goal', { label: get('label'), unit: get('unit'), expectedVersion: 0 })
                  )}
                >
                  <Entry name="label" label="Goal name" />
                  <Entry name="unit" label="Unit" initial="USD" />
                  <button disabled={busy} className="primary">
                    Save goal
                  </button>
                </form>
              </details>
            </div>
            {goal && <GoalDetails goal={goal} key={goal.id + '-' + goal.version} save={save} busy={busy} />}
            <section id="requests">
              <Panel title="Review requests">
                {!data.pending.length && <p>No pending changes.</p>}
                {data.pending.map((p) => (
                  <ReviewRequest
                    key={p.proposalId}
                    proposal={p}
                    goal={data.goals.find((g) => g.id === p.goalId)}
                    busy={busy}
                    save={save}
                  />
                ))}
              </Panel>
            </section>
            <section id="history">
              <Panel title="Decision history">
                {!data.history.length && <p>No recorded changes.</p>}
                {data.history.map((e) => (
                  <details key={e.client + ':' + e.requestId}>
                    <summary>
                      {e.status} · {data.goals.find((g) => g.id === e.goalId)?.label ?? 'New goal'} ·{' '}
                      {describe(e.change)}
                    </summary>
                    {e.previous && (
                      <p>
                        Previous value · {number(e.previous.value)} {e.change.unit}
                      </p>
                    )}
                    <p>
                      {e.client} · {e.recordedAt} · Version {e.version}
                    </p>
                    <p>
                      {e.observationId ?? e.proposalId ?? e.goalId} {e.reason}
                    </p>
                  </details>
                ))}
              </Panel>
            </section>
          </>
        )}
      </div>
    </Workspace>
  );
}
