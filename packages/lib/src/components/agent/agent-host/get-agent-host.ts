import { agentHostState } from '@dockflow/lib/components/agent/agent-host/agent-host-state';
import type { AgentHost } from '@dockflow/lib/components/agent/agent-host/agent-host-types';

/** The registered agent host, or the signed-out/local-only defaults. */
export function getAgentHost(): AgentHost {
  return agentHostState.host;
}
