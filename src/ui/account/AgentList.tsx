export type Agent = { id: string; name: string; writable: boolean; expires_at: string };
export type AgentListState = Agent[] | 'loading' | 'failed';

export function AgentList({ agents, busy, retry, revoke }: {
  agents: AgentListState;
  busy: boolean;
  retry: () => void;
  revoke: (agent: Agent) => void;
}) {
  if (agents === 'loading') return <p role="status">Loading agent tokens…</p>;
  if (agents === 'failed') return (
    <div role="alert" className="agent-error">
      Couldn’t load agent tokens. Current access is unknown.
      <button disabled={busy} onClick={retry}>Retry</button>
    </div>
  );
  if (!agents.length) return <p role="status">No tokens yet.</p>;
  return agents.map(agent => {
    const expires = new Date(agent.expires_at);
    const expired = expires.getTime() <= Date.now();
    return (
      <div className="agent" key={agent.id}>
        <div>
          <h3>{agent.name}</h3>
          <p>{expired ? 'No access · Expired' : 'Expires'} <time dateTime={agent.expires_at}>{expires.toLocaleString()}</time></p>
          <p>{expired ? 'Previous permissions' : 'Permissions'} · Read all notes, attachments and workspace data, including goals and income.
            {agent.writable ? ' Create and edit notes and add or remove files without review.' : ' Read only. Cannot change notes or files.'}
          </p>
        </div>
        <button disabled={busy} aria-label={'Revoke ' + agent.name} onClick={() => revoke(agent)}>
          Revoke
        </button>
      </div>
    );
  });
}
