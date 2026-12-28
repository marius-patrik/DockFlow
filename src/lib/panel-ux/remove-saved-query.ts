import type { SavedQuery } from './query-history-types';

/** Remove one saved query by name; unknown names leave the list intact. */
export function removeSavedQuery(saved: SavedQuery[], name: string): SavedQuery[] {
  return saved.filter((entry) => entry.name !== name);
}
