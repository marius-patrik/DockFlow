import { isPlanPath } from './is-plan-path';
import { todoSectionForRow } from './todo-section-for-row';
import { PLAN_PATH } from './todo-table';

/** Legacy split-file home for a row, kept for old-branch merges. */
export function todoFileForRow(cells: string[], currentFile = PLAN_PATH): string {
  if (isPlanPath(currentFile)) return PLAN_PATH;
  const section = todoSectionForRow(
    cells,
    currentFile.includes('DECISIONS')
      ? 'DECISIONS'
      : currentFile.includes('BACKLOG')
        ? 'BACKLOG'
        : 'TODO',
  );
  return `.agents/${section}.md`;
}
