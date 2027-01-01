import { BookOpen, ChartNoAxesColumn, History, Scale } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Panel, Workspace } from '../Workspace';
import type { review } from '../../../ontology/review.ts';

export type ReviewSnapshot = ReturnType<typeof review>;
type Gap = ReviewSnapshot['income']['milestones'][number]['business'];

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 });
const money = (amount: number | null | undefined) => amount == null ? 'Unknown' : usd.format(amount);
const delta = (part: Gap) => part === null ? 'Unknown' : part.gap ? money(part.gap) + ' short' : money(part.surplus) + ' above';
const dates = ['Jan 5 · Choose a test', 'Jan 7 · Check delivery', 'Jan 9 · Revisit the choice'];

const tiers = ['minimum', 'target', 'aspiration'];

function ReviewPanels({ snapshot, previous, goals }: { goals: boolean; snapshot: ReviewSnapshot; previous?: ReviewSnapshot }) {
  const { history, due, income, scenarios, skills: [skill], findings: [finding] } = snapshot;
  const milestones = [...income.milestones].sort((a, b) => tiers.indexOf(a.label) - tiers.indexOf(b.label));
  const minimum = milestones.find(m => m.label === 'minimum')?.business;
  const application = skill.application[0];
  return <>
    {!goals && <Panel className="history" icon={History} title="Decision history">
      {history.map(choice => {
        const result = choice.outcomes[0];
        return <div key={choice.id} className="decision">
          <time>{choice.effective}</time>
          <h3>{choice.label}</h3>
          <p>{`${choice.rationale} Annual target at the time was ${money(choice.milestone?.value)}.`}</p>
          {choice.expectedHours != null && <p>{`Expected ${choice.expectedHours} hours. ${result
            ? 'Delivered in ' + result.measurements[0].value + ' hours, ' + result.overrun + ' over estimate.'
            : 'Review scheduled for ' + choice.review + '.'}`}</p>}
        </div>;
      })}
      {due.map(task => <p key={task.id} className="due-today">{`Due today · ${task.label} → ${task.goals.join(' / ')}`}</p>)}
    </Panel>}
    <Panel id="goals" className="income" icon={ChartNoAxesColumn} title="Ownership income">
      {minimum && <p className="income-summary">Ownership income is <strong>{minimum.gap
        ? money(minimum.gap) + ' below minimum'
        : minimum.surplus ? money(minimum.surplus) + ' above minimum' : 'at minimum'}.</strong></p>}
      <p>{`${income.year} · ${income.currency} · ${income.coverage?.coverage ?? 'Unknown'} year`}</p>
      <h3 className="gross"><span>{money(income.business)}</span> of {money(income.total)} gross</h3>
      <p>{`${money(income.withoutWages)} without outside wages, including investments.`}</p>
      {milestones.map(m => {
        const prior = previous?.income.milestones.find(row => row.label === m.label);
        return <div className="milestone" key={m.label}>
          <h3>{m.label[0].toUpperCase() + m.label.slice(1)} · <span>{money(m.value)}</span></h3>
          {prior && prior.value !== m.value && <small>Previously {money(prior.value)}</small>}
          <p className="income-gaps">
            <span>{`Ownership ${delta(m.business)}`}</span>
            <span>{`Total ${delta(m.total)}`}</span>
          </p>
        </div>;
      })}
    </Panel>
    {!goals && <Panel className="options" icon={Scale} title="Compare options">
      <p>12 months · USD · One operator</p>
      {scenarios.map(option => <details key={option.id}>
        <summary>{option.label} · <span>{money(option.capital)} at risk</span></summary>
        <p>{`${option.hoursPerWeek} hours per week · ${option.coverage}. Projected owner income · ${money(option.ownerIncome)}`}</p>
        {!!option.testCost && <p>{`Test with one buyer for ${money(option.testCost)}.`}</p>}
        {!!option.largestGroupLoss && <p>{`Losing the largest customer group costs ${money(option.largestGroupLoss)} in revenue, leaving ${money(option.cashAfterLoss)} after debt with costs fixed.`}</p>}
        {option.screens.map(c => <p key={c.id}>{`${c.label} · ${100 * c.minimum}% ${c.confirmed ? 'binding' : 'provisional'}`}</p>)}
        <p>{`Unknown · ${option.missing.join(', ')}. ${option.next}`}</p>
      </details>)}
    </Panel>}
    <Panel id="skills" className="evidence" icon={BookOpen} title="Evidence and skills">
      <h3>{skill.label}</h3>
      <p>{`Shared by the prospective ${skill.roles[0].label} role and the service pilot.`}</p>
      <p>{`${skill.study[0].label} completed. ${application
        ? application.label + ' · ' + application.assessment + '.' : 'No work sample yet.'}`}</p>
      <h3>{finding.label}</h3>
      <p>{`${finding.claim} ${finding.relevance}. Payment and renewal remain unproven.`}</p>
    </Panel>
  </>;
}

export function DecisionReview({ reviews }: { reviews: ReviewSnapshot[] }) {
  const [day, setDay] = useState(0);
  const [hash, setHash] = useState(location.hash);
  const goals = hash === '#goals' || hash === '#skills';
  useEffect(() => {
    const change = () => setHash(location.hash);
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    document.title = (goals ? 'Goals' : 'Decision review') + ' · Intelli';
    if (hash === '#skills') document.getElementById('skills')?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [goals, hash]);
  return (
    <Workspace active={goals ? 'goals' : 'review'}>
      <header className="page-bar">
        <div><h1>{goals ? 'Goals' : 'Forecasting studio'}</h1><p className="subtitle">{goals ? 'Milestones' : 'Decision review'} · January 2026</p></div>
        <label className="field">Review date
          <select id="day" value={dates[day]} onChange={event => setDay(event.currentTarget.selectedIndex)}>
            {dates.map(date => <option key={date}>{date}</option>)}
          </select>
        </label>
      </header>
      <div id="review" className={goals ? 'grid' : 'grid decision-panels'} aria-live="polite">
        <ReviewPanels goals={goals} snapshot={reviews[day]} previous={reviews[day - 1]}/>
      </div>
    </Workspace>
  );
}
