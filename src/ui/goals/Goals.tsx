import { useState, type ReactNode } from 'react';
import { Panel } from '../Workspace';
import { Reviewer, VerdictForm, submit, type ReviewerProps } from './Reviewer';
import type { Change, Event } from '../../../server/contracts.ts';
import type { Row } from '../../../ontology/records.ts';
import type { GoalView } from '../../../server/queries.ts';

export interface GoalsData {
  goals: GoalView[];
  pending: Event[];
  evidence?: Map<string, Pick<Row, 'id' | 'label' | 'source' | 'effective'>>;
  history: Event[];
}
export interface Props extends ReviewerProps {
  data?: GoalsData;
}
const number = (value: number) => value.toLocaleString('en-US');
const date = () => new Date().toISOString().slice(0, 10);
function Entry({
  label,
  name,
  type = 'text',
  optional,
  initial,
  hint,
  children,
}: {
  label: string;
  name: string;
  type?: string;
  optional?: boolean;
  initial?: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <label>
      {label}
      {children ?? (
        <input
          name={name}
          aria-describedby={hint}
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
  if (change.action === 'create_goal') return 'New goal';
  if (!goal) return 'Current goal unavailable';
  const previous =
    change.action === 'set_milestone'
      ? goal.milestones.find((m) => m.label === change.tier)
      : goal.recent.find((r) => r.period === change.period);
  return previous?.value == null ? 'No matching value' : number(previous.value) + ' ' + goal.unit;
}

export function ReviewRequest({
  proposal,
  goal,
  evidence,
  reviewer,
}: {
  proposal: Event;
  evidence?: GoalsData['evidence'];
  goal?: GoalView;
  reviewer: ReviewerProps;
}) {
  const { change } = proposal;
  const stale = !!goal && proposal.expectedVersion !== goal.version;
  const subject = change.action === 'create_goal' ? change.label : goal?.label ?? 'Goal unavailable';
  const title = change.action === 'create_goal' ? 'Create goal' :
    change.action === 'record_progress' ? 'Report progress for ' + change.period :
    'Set ' + (change.tier === 'aspiration' ? 'aspirational' : change.tier) + ' milestone';
  const effect = change.action === 'create_goal' ? 'creates this goal using the proposed unit' :
    change.action === 'record_progress' ? 'adds a dated report and leaves verified income unchanged' :
    'sets this milestone and keeps the previous value in history';
  // The hosted studio namespace can also contain owner-created goals.
  // Only the fixture goals carry the source assigned by ontology/studio.ts.
  const synthetic = !document.body.dataset.hosted || goal?.source === 'notes/' + goal?.id;
  return (
    <div className="request">
      <h3>{title} · {subject}</h3>
      {synthetic && <strong className="studio-label">Synthetic studio data</strong>}
      <p>Proposed by {proposal.client} · {proposal.recordedAt.slice(0, 10)}</p>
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
      <p><b>Reason</b> · <span>{proposal.reason || 'No reason provided.'}</span></p>
      {proposal.evidenceIds.length ? (
        <div className="proposal-evidence">
          <b>Supporting evidence</b>
          <ul>{[...new Set(proposal.evidenceIds)].map(id => {
            const item = evidence?.get(id);
            return <li key={id}>{item
              ? <>{item.label} · {item.source} · <time>{item.effective}</time> · {id}</>
              : <>Evidence unavailable · {id}</>}
            </li>;
          })}</ul>
        </div>
      ) : <p>No supporting evidence linked.</p>}
      <p>Approval {effect}. Rejection closes the request without applying it.</p>
      {stale && <p className="warning">The goal changed. Reject this suggestion and request a fresh one.</p>}
      <VerdictForm {...reviewer} proposalId={proposal.proposalId}
        expectedVersion={proposal.expectedVersion} stale={stale} />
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
          <p className="subtitle">Verified income counts payment receipts. A progress report is a separate measurement.</p>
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
            <p className="report-hint" id="amount-hint">
              {goal.unit.toLowerCase() === 'points'
                ? 'Points are your own scoring scale for this goal. Use the same scale as its milestones.'
                : 'Enter a whole number in ' + goal.unit + ' for this goal.'}
              {' '}The latest observation for the period sets reported progress. Intelli uses this value once. Only payment receipts count toward verified income.
            </p>
            <Entry name="value" label={'Amount (' + goal.unit + ')'} type="number" hint="amount-hint" />
            <Entry name="period" label="Period (YYYY or YYYY-MM)" initial={period} />
            <Entry name="observedOn" label="Observation date" type="date" initial={date()} />
            <Entry name="source" label="Source" hint="source-hint" />
            <p className="report-hint" id="source-hint">Name where the figure came from, such as a weekly tally or a dated statement.</p>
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

export function Goals({ data, ...reviewer }: Props) {
  const { busy, save } = reviewer;
  const [selected, setSelected] = useState('');
  const goal = data?.goals.find((g) => g.id === selected) ?? data?.goals[0];
  const nav = data && (
    <>
      <a href="#requests">
        Review requests <span className="count">{data.pending.length}</span>
      </a>
      <a href="#history">Decision history</a>
    </>
  );
  return (
    <Reviewer {...reviewer} page="goals" navigation={nav}>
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
          <section id="requests" tabIndex={-1}>
            <Panel title="Review requests">
              {!data.pending.length && <p>No pending changes.</p>}
              {data.pending.map((p) => (
                <ReviewRequest
                  key={p.proposalId}
                  proposal={p}
                  evidence={data.evidence}
                  goal={data.goals.find((g) => g.id === p.goalId)}
                  reviewer={reviewer}
                />
              ))}
            </Panel>
          </section>
          <section id="history" tabIndex={-1}>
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
    </Reviewer>
  );
}
