import type { ToolCallStatus } from '@/components/hairline/tool-call';

export function toolPartStatus(state: unknown): ToolCallStatus {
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
