import type { ProjectField, ProjectItem } from '@dockflow/lib/github-projects';
import { fieldValueOf } from './field-value-of';

/**
 * Completion progress: an item counts done when its Status option reads
 * Done/Closed/Complete, or its issue/PR is closed/merged.
 */
export function projectProgress(
  items: ProjectItem[],
  statusField: ProjectField | null,
): { done: number; total: number; percent: number } {
  const total = items.length;
  const done = items.filter((item) => {
    if (['closed', 'merged'].includes(item.content.state.toLowerCase())) return true;
    if (!statusField) return false;
    const display = fieldValueOf(item, statusField.id)?.display.toLowerCase() ?? '';
    return ['done', 'closed', 'complete', 'completed'].includes(display);
  }).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}
