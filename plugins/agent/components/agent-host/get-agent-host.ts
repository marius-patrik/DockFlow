import { agentHostState } from './agent-host-state';
import type { AgentHost } from './agent-host-types';

/** The registered agent host, or the signed-out/local-only defaults. */
export function getAgentHost(): AgentHost {
  return agentHostState.host;
}
