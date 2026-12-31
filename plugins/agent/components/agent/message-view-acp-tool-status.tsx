import type { ToolCallStatus } from '@dockflow/lib/components/hairline/tool-call';

export function acpToolStatus(status: unknown): ToolCallStatus {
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
