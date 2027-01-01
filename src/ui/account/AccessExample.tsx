import { useState } from 'react';
import { OwnerSections } from '../Workspace';
import { AgentList, type AgentListState } from './AgentList';

const examples: AgentListState = [
  { name: 'Research assistant', id: 'demo-one', writable: false, expires_at: '2099-01-01' },
  { name: 'Writing assistant', id: 'demo-two', writable: true, expires_at: '2099-01-01' },
];

export function AccessExample() {
  const [agents, setAgents] = useState<AgentListState>(examples);
  return <>
    <div inert><OwnerSections active="settings"/></div>
    <div className="heading">
      <h3>Agent tokens</h3>
      <label className="field">Example state
        <select value={typeof agents === 'string' ? agents : agents.length ? 'ready' : 'empty'}
          onChange={event => {
            const next = event.target.value;
            setAgents(next === 'loading' || next === 'failed' ? next : next === 'empty' ? [] : examples);
          }}>
          <option value="ready">Loaded</option>
          <option value="loading">Loading</option>
          <option value="failed">Unavailable</option>
          <option value="empty">Empty</option>
        </select>
      </label>
    </div>
    <AgentList agents={agents} busy={false} retry={() => setAgents(examples)}
      revoke={agent => Array.isArray(agents) && setAgents(agents.filter(other => other.id !== agent.id))}/>
  </>;
}
