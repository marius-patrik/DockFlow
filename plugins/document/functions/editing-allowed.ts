import type { FinalState, OpenMode } from './backstage';
import { canEditInMode } from './can-edit-in-mode';

/** Mark-as-final and read-only/protected modes all block editing. */
export function editingAllowed(mode: OpenMode, finalState: FinalState): boolean {
  return canEditInMode(mode) && !finalState.final;
}
