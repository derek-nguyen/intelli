import type { WorkspaceEvent } from '../../../server/contracts.ts';
import { useState } from 'react';
import { Reviewer, submit, type ReviewerProps } from './Reviewer';
import { Panel } from '../Workspace';

export type AreaFilter = { day: string; period: 'today' | 'week'; area: string };
type Named = { id: string; label: string };
type Project = Named & { areaIds: string[] };
type Work = Project & {
  initiative: string;
  due: string;
  dueStatus: 'overdue' | 'today' | 'upcoming';
};
type Suggestion = Pick<
  WorkspaceEvent,
  'proposalId' | 'client' | 'reason' | 'evidenceIds' | 'version' | 'change'
>;
export interface AreaData {
  areas: Named[];
  projects: Project[];
  work: Work[];
  pending: Suggestion[];
}
interface Props extends ReviewerProps {
  data?: AreaData;
  filter: AreaFilter;
  currentDay: string;
  browse: (filter: AreaFilter) => void;
}

function names(items: Named[]) {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { label } of items) {
    if (seen.has(label)) repeated.add(label);
    seen.add(label);
  }
  return new Map(items.map(({ id, label }) => [id, repeated.has(label) ? label + ' · ' + id : label]));
}
function week(day: string) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const monday = d.toISOString().slice(0, 10);
  d.setUTCDate(d.getUTCDate() + 6);
  return <>{'Week of '}<time>{monday}</time> – <time>{d.toISOString().slice(0, 10)}</time></>;
}
const statuses = { overdue: 'Overdue', today: 'Due today', upcoming: 'Upcoming' };

function LinkProject({
  areas,
  projects,
  filter,
  save,
  busy,
}: {
  areas: Map<string, string>;
  projects: Project[];
  filter: AreaFilter;
  save: Props['save'];
  busy: boolean;
}) {
  const [areaId, setAreaId] = useState(() => {
    if (areas.has(filter.area)) return filter.area;
    const ids = [...areas.keys()];
    return ids.find((id) => projects.some((project) => !project.areaIds.includes(id))) ?? ids[0];
  });
  const available = projects.filter((project) => !project.areaIds.includes(areaId));
  const labels = names(projects);
  return (
    <form
      onSubmit={submit((get) =>
        save('link_area', { expectedVersion: 0, areaId, initiativeId: get('project') })
      )}
    >
      <label>
        Destination area
        <select
          aria-label="Destination area"
          disabled={busy}
          value={areaId}
          onChange={(e) => setAreaId(e.target.value)}
        >
          {[...areas].map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {available.length ? (
        <>
          <label>
            Project
            <select aria-label="Project" required name="project" disabled={busy} key={areaId} defaultValue="">
              <option value="" disabled>
                Choose a project
              </option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {labels.get(p.id)}
                </option>
              ))}
            </select>
          </label>
          <button disabled={busy} className="primary">
            Link project
          </button>
        </>
      ) : (
        <p>Every available project is already linked to this area.</p>
      )}
    </form>
  );
}

function Contents({ data, filter, currentDay, browse, busy, save, error }: Props & { data: AreaData }) {
  const { day, period, area } = filter;
  const areas = names(data.areas);
  const projects = names(data.projects);
  const memberships = (ids: string[]) => ids.map((id) => areas.get(id)).join(' · ') || 'Unassigned';
  const visible = data.projects.filter(
    (p) => !area || (area === '*' ? !p.areaIds.length : p.areaIds.includes(area))
  );
  const historical = day !== currentDay;
  const locked = busy || !!error;
  return (
    <>
      <div className="controls">
        <div className="period" role="group" aria-label="Work period">
          {(['today', 'week'] as const).map((value) => (
            <button
              key={value}
              disabled={busy}
              aria-pressed={period === value}
              onClick={() => browse({ ...filter, period: value })}
            >
              {value === 'week' ? 'Week' : 'Today'}
            </button>
          ))}
        </div>
        <label className="field">
          Area{' '}
          <select
            aria-label="Area"
            disabled={busy}
            value={area}
            onChange={(e) => browse({ ...filter, area: e.target.value })}
          >
            <option value="">All areas</option>
            <option value="*">Unassigned</option>
            {[...areas].map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <form key={day} onSubmit={submit((get) => browse({ ...filter, day: get('day'), area: '' }))}>
          <label>
            Day (UTC)
            <input name="day" type="date" required max={currentDay} defaultValue={day} />
          </label>
          <button disabled={busy}>View</button>
        </form>
      </div>
      {historical && (
        <div className="controls">
          <small>Historical view · Read only</small>
          <button disabled={busy} onClick={() => browse({ ...filter, day: currentDay, area: '' })}>
            Return to today
          </button>
        </div>
      )}
      <section className="group" id="work">
        <div className="heading">
          <h2>{period === 'today' ? 'Due through ' + day : week(day)}</h2>
          <small>{data.work.length} open · UTC</small>
        </div>
        {data.work.length ? (
          <ul className="priorities">
            {data.work.map((task) => (
              <li key={task.id} className="item">
                <div>
                  <div>
                    <b>{task.label}</b>
                    <small>
                      {projects.get(task.initiative)} · {memberships(task.areaIds)}
                    </small>
                  </div>
                  <div className="due">
                    <b data-due={task.dueStatus}>{statuses[task.dueStatus]}</b>
                    <small>{task.due}</small>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="message">No matching work due.</p>
        )}
      </section>
      <section id="projects">
        <Panel title="Projects and areas">
          {!data.areas.length && (
            <p>No areas yet. {historical ? '' : 'Create one to organize your projects.'}</p>
          )}
          {!data.projects.length ? (
            <p>No projects available to link.</p>
          ) : visible.length ? (
            <ul className="assignments">
              {visible.map((p) => (
                <li key={p.id}>
                  <b>{projects.get(p.id)}</b>
                  <small>{memberships(p.areaIds)}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p>{area === '*' ? 'All projects have an area.' : 'No projects linked to this area.'}</p>
          )}
          {!historical && (
            <>
              <form
                key={data.areas.length}
                onSubmit={submit((get) => save('create_area', { label: get('label'), expectedVersion: 0 }))}
              >
                <label>
                  Area name
                  <input name="label" maxLength={200} required pattern=".*\S.*" placeholder="e.g. Finance" />
                </label>
                <button disabled={locked} className="primary">
                  Create area
                </button>
              </form>
              {!!areas.size && !!data.projects.length && (
                <LinkProject
                  key={JSON.stringify([area, ...areas.keys()])}
                  areas={areas}
                  projects={data.projects}
                  filter={filter}
                  save={save}
                  busy={locked}
                />
              )}
            </>
          )}
        </Panel>
      </section>
      {!historical && (
        <section id="suggestions">
          <Panel title="Review suggestions">
            {!data.pending.length && <p>No pending suggestions.</p>}
            {data.pending.map((p) => {
              const c = p.change;
              const project =
                c.action === 'link_area' ? data.projects.find((x) => x.id === c.initiativeId) : undefined;
              const stale =
                c.action === 'link_area' &&
                (!project || !areas.has(c.areaId) || project.areaIds.includes(c.areaId));
              return (
                <div className="request" key={p.proposalId}>
                  <h3>
                    {project ? projects.get(project.id) : 'Create an area'} · {p.client}
                  </h3>
                  <div className="compare">
                    <div>
                      <small>Current areas</small>
                      <b>
                        {project ? memberships(project.areaIds) : [...areas.values()].join(' · ') || 'None'}
                      </b>
                    </div>
                    <div>
                      <small>{c.action === 'link_area' ? 'Link to' : 'New area'}</small>
                      <b>{c.action === 'link_area' ? areas.get(c.areaId) : c.label}</b>
                    </div>
                  </div>
                  <p>{p.reason}</p>
                  {!!p.evidenceIds.length && <p>Evidence · {p.evidenceIds.join(', ')}</p>}
                  {stale && (
                    <p className="warning">The assignment changed. Reject this suggestion to close it.</p>
                  )}
                  <form
                    onSubmit={submit((get, button) => {
                      if (button === 'approve_change' || button === 'reject_change')
                        save(button, {
                          proposalId: p.proposalId,
                          expectedVersion: p.version,
                          reason: get('reason'),
                        });
                    })}
                  >
                    <label>
                      Review reason
                      <input
                        required
                        maxLength={200}
                        name="reason"
                        pattern=".*\S.*"
                        onKeyDown={(event) => {
                          // Enter in the reason field must never choose the first verdict.
                          if (event.key === 'Enter') event.preventDefault();
                        }}
                      />
                    </label>
                    <button className="primary" disabled={locked || stale} value="approve_change">
                      Approve
                    </button>
                    <button disabled={locked} value="reject_change">
                      Reject
                    </button>
                  </form>
                </div>
              );
            })}
          </Panel>
        </section>
      )}
    </>
  );
}

export function Areas(props: Props) {
  const { data, ...rest } = props;
  return (
    <Reviewer
      {...rest}
      page="workspace"
      navigation={
        data && (
          <>
            <a href="#projects">Projects and areas</a>
            {props.filter.day === props.currentDay && (
              <a href="#suggestions">
                Review suggestions <span className="count">{data.pending.length}</span>
              </a>
            )}
          </>
        )
      }
    >
      {data && <Contents {...rest} data={data} />}
    </Reviewer>
  );
}
