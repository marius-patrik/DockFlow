import type { Rect } from './artboard-view';
import { boundsOf } from './bounds-of';
import type { VectorDocument } from './model';
import { findNode } from './selection-find-node';

/** Bounds of the current selection (preview/geometric per preference). */
export function selectionBoundsOf(doc: VectorDocument, ids: string[]): Rect | null {
  const nodes = ids.flatMap((id) => findNode(doc, id) ?? []);
  return boundsOf(nodes, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
}
