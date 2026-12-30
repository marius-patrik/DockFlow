import { todoRowIsBacklog } from './todo-row-is-backlog';
import { todoRowNeedsMaintainerApproval } from './todo-row-needs-maintainer-approval';
import { todoRowNotAgentClosable } from './todo-row-not-agent-closable';
import { todoSectionForRow } from './todo-section-for-row';
import type { MergedTodoRow, PlanSection } from './todo-table';

export function finaliseRow(
  cells: string[],
  first: number,
  sectionHint: PlanSection,
): MergedTodoRow {
  // Approval/gated/backlog marker rows are never active work.
  if (
    todoRowNeedsMaintainerApproval(cells) ||
    todoRowNotAgentClosable(cells) ||
    todoRowIsBacklog(cells)
  )
    cells[2] = 'no';
  return { first, section: todoSectionForRow(cells, sectionHint), cells };
}
