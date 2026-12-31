import { agentHostState } from './agent-host-state';
import type { AgentHost } from './agent-host-types';

/** Register (merge) the agent host. Called by the client glue
 * before the Agent surfaces load. */
export function registerAgentHost(partial: Partial<AgentHost>): void {
  agentHostState.host = { ...agentHostState.host, ...partial };
}
