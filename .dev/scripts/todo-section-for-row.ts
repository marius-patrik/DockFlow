import { todoRowIsBacklog } from './todo-row-is-backlog';
import { todoRowNeedsMaintainerApproval } from './todo-row-needs-maintainer-approval';
import { todoRowNotAgentClosable } from './todo-row-not-agent-closable';
import type { PlanSection } from './todo-table';

/**
 * Section rule (2026-12-30): TODO holds agent-closable work that is
 * not editor parity checklist work or explicitly later work,
 * whatever its priority. BACKLOG holds editor parity checklist rows
 * and explicitly later rows (marker rows).
 * DECISIONS holds decisions awaiting the owner plus anything that is
 * not agent-closable (every approval-marker and
 * not-agent-closable-marker row, whatever its priority). One row is
 * one task: checklist work explodes by section group with at most
 * PLAN_OPEN_BOX_CAP open boxes per row, stated in Status/counts; the
 * merge-artefacts gate refuses umbrella markers, larger open-box
 * counts and rows without an issue link. Numbers are sequential
 * position 1..N in
 * file order across all sections (2026-12-28): every
 * add/remove/move/reorder renumbers in the same change
 * (`bun run plan:renumber`); the merge-artefacts gate enforces it.
 */
export function todoSectionForRow(cells: string[], _current: PlanSection = 'TODO'): PlanSection {
  if (todoRowNeedsMaintainerApproval(cells) || todoRowNotAgentClosable(cells)) return 'DECISIONS';
  if (todoRowIsBacklog(cells)) return 'BACKLOG';
  return 'TODO';
}
