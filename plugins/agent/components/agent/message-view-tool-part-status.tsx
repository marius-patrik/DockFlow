import type { AgentToolCallStatus } from '../agent-host/agent-host-types';

export function toolPartStatus(state: unknown): AgentToolCallStatus {
  switch (state) {
    case 'input-streaming':
      return 'preparing';
    case 'output-available':
      return 'done';
    case 'output-error':
      return 'error';
    case 'output-denied':
      return 'denied';
    default:
      return 'running';
  }
}
