import type { EdgeLine } from '@dockflow/plugin-diagram/functions/diagram-model';
export function dashArray(line: EdgeLine): string | undefined {
  if (line === 'dashed') return '8 5';
  if (line === 'dotted') return '2 5';
  return undefined;
}
