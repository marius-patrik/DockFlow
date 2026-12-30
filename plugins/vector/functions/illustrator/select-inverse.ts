import type { VectorDocument } from './model';
import { selectableTopLevel } from './selectable-top-level';

export function selectInverse(doc: VectorDocument, current: string[]): string[] {
  const set = new Set(current);
  return selectableTopLevel(doc).filter((id) => !set.has(id));
}
