import type { DiffLine } from '../../functions/github-diff';

export function lineClass(kind: DiffLine['kind']): string {
  if (kind === 'add') return 'bg-success/10';
  if (kind === 'delete') return 'bg-destructive/10';
  if (kind === 'hunk') return 'bg-info/10 text-info';
  return '';
}
