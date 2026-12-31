import type { AgentToolCallStatus } from '../agent-host/agent-host-types';

export function acpToolStatus(status: unknown): AgentToolCallStatus {
  switch (status) {
    case 'completed':
      return 'done';
    case 'failed':
      return 'error';
    case 'in_progress':
      return 'running';
    default:
      return 'preparing';
  }
}
