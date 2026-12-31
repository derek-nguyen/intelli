import { Fragment, useState } from 'react';
import { Panel, Workspace } from '../Workspace';
import type { review } from '../../../ontology/review.ts';

export type ReviewSnapshot = ReturnType<typeof review>;
type Gap = ReviewSnapshot['income']['milestones'][number]['business'];

const money = (amount: number | null | undefined) => amount == null ? 'Unknown' : '$' + amount.toLocaleString('en-US');
const delta = (part: Gap) => part === null ? 'Unknown' : part.gap ? money(part.gap) + ' short' : money(part.surplus) + ' above';
const dates = ['Jan 5 · Choose a test', 'Jan 7 · Check delivery', 'Jan 9 · Revisit the choice'];

function ReviewPanels({ snapshot }: { snapshot: ReviewSnapshot }) {
  const { history, due, income, scenarios, skills: [skill], findings: [finding] } = snapshot;
  const application = skill.application[0];
  return <>
    <Panel title="Decision history">
      {history.map(choice => {
        const result = choice.outcomes[0];
        return <Fragment key={choice.id}>
          <h3>{`${choice.label} · ${choice.effective}`}</h3>
          <p>{`${choice.rationale} Annual target at the time was ${money(choice.milestone?.value)}.`}</p>
          {choice.expectedHours != null && <p>{`Expected ${choice.expectedHours} hours. ${result
            ? 'Delivered in ' + result.measurements[0].value + ' hours, ' + result.overrun + ' over estimate.'
            : 'Review scheduled for ' + choice.review + '.'}`}</p>}
        </Fragment>;
      })}
      {due.map(task => <p key={task.id}>{`Due today · ${task.label} → ${task.goals.join(' / ')}`}</p>)}
    </Panel>
    <Panel title="Ownership income">
      <p>{`${income.year} · ${income.currency} · ${income.coverage?.coverage ?? 'Unknown'} year`}</p>
      <h3>{`${money(income.business)} of ${money(income.total)} gross`}</h3>
      <p>{`${money(income.withoutWages)} without outside wages, including investments.`}</p>
      {income.milestones.map(m => <Fragment key={m.id}>
        <h3>{`${m.label[0].toUpperCase() + m.label.slice(1)} · ${money(m.value)}`}</h3>
        <p className="income-gaps">
          <span>{`Ownership ${delta(m.business)}`}</span>
          <span>{`Total ${delta(m.total)}`}</span>
        </p>
      </Fragment>)}
    </Panel>
    <Panel title="Compare options">
      <p>12 months · USD · One operator</p>
      {scenarios.map(option => <details key={option.id}>
        <summary>{option.label} · <span>{money(option.capital)} at risk</span></summary>
        <p>{`${option.hoursPerWeek} hours per week · ${option.coverage}. Projected owner income · ${money(option.ownerIncome)}`}</p>
        {!!option.testCost && <p>{`Test with one buyer for ${money(option.testCost)}.`}</p>}
        {!!option.largestGroupLoss && <p>{`Losing the largest customer group costs ${money(option.largestGroupLoss)} in revenue, leaving ${money(option.cashAfterLoss)} after debt with costs fixed.`}</p>}
        {option.screens.map(c => <p key={c.id}>{`${c.label} · ${100 * c.minimum}% ${c.confirmed ? 'binding' : 'provisional'}`}</p>)}
        <p>{`Unknown · ${option.missing.join(', ')}. ${option.next}`}</p>
      </details>)}
    </Panel>
    <Panel title="Evidence and skills">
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
  return (
    <Workspace active="review">
      <header className="page-bar">
        <div><h1>Forecasting studio</h1><p className="subtitle">Decision review · January 2026</p></div>
        <label className="field">Review date
          <select id="day" value={dates[day]} onChange={event => setDay(event.currentTarget.selectedIndex)}>
            {dates.map(date => <option key={date}>{date}</option>)}
          </select>
        </label>
      </header>
      <div id="review" className="grid decision-panels" aria-live="polite">
        <ReviewPanels key={day} snapshot={reviews[day]}/>
      </div>
    </Workspace>
  );
}
