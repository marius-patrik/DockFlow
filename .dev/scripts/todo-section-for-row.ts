import { todoRowIsBacklog } from './todo-row-is-backlog';
import { todoRowNeedsMaintainerApproval } from './todo-row-needs-maintainer-approval';
import { todoRowNotAgentClosable } from './todo-row-not-agent-closable';
import type { PlanSection } from './todo-table';

/**
 * Section rule (2026-12-29): TODO holds everything that is not editor
 * parity checklist work, explicitly later work, or approval-gated,
 * whatever its priority. BACKLOG holds editor parity checklist rows
 * and explicitly later rows (marker rows).
 * DECISIONS holds decisions awaiting the owner (every approval-marker
 * row, whatever its priority). Numbers are sequential position 1..N in
 * file order across all sections (2026-12-28): every
 * add/remove/move/reorder renumbers in the same change
 * (`bun run plan:renumber`); the merge-artefacts gate enforces it.
 */
export function todoSectionForRow(cells: string[], _current: PlanSection = 'TODO'): PlanSection {
  if (todoRowNeedsMaintainerApproval(cells) || todoRowNotAgentClosable(cells)) return 'DECISIONS';
  if (todoRowIsBacklog(cells)) return 'BACKLOG';
  return 'TODO';
}
