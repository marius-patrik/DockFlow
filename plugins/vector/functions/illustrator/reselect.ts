import type { VectorDocument } from './model';
import { selectableTopLevel } from './selectable-top-level';

/** Reselect: the previous selection, filtered to nodes that still exist. */
export function reselect(doc: VectorDocument, previous: string[]): string[] {
  const alive = new Set(selectableTopLevel(doc));
  return previous.filter((id) => alive.has(id));
}
