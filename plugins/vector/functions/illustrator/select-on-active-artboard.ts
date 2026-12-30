import { activeArtboard } from './active-artboard';
import { nodeBounds, type VectorDocument } from './model';
import { selectableTopLevel } from './selectable-top-level';
import { rectsIntersect } from './selection-rects-intersect';

export function selectOnActiveArtboard(doc: VectorDocument): string[] {
  const board = activeArtboard(doc);
  return doc.nodes
    .filter((n) => selectableTopLevel(doc).includes(n.id) && rectsIntersect(nodeBounds(n), board))
    .map((n) => n.id);
}
