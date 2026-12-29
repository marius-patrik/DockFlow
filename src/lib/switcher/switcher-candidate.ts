/**
 * One row in the MRU switcher (UX §2 recently used + favourites in one
 * switcher): an open panel, or a closed recent entity — a file from
 * the persisted recent-files list or an Agent conversation from the
 * local mirror — that reopens on commit. `id` is the favourites key:
 * panel ids stay bare for compatibility, closed entities are prefixed.
 */
export interface SwitcherCandidate {
  id: string;
  kind: 'panel' | 'file' | 'chat';
  /** Panel id, file path, or conversation id as a string. */
  target: string;
  /** Display label; panel rows resolve their title at render. */
  label: string;
  /** Secondary text (file path, conversation kind). */
  detail: string;
}
