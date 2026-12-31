import { boundsOf } from './bounds-of';
import type { VectorDocument } from './model';
import { findNode } from './selection-find-node';
import { zoomToFit } from './zoom-to-fit';

/** Zoom-to-selection view transform for a viewport. */
export function zoomToSelection(
  doc: VectorDocument,
  ids: string[],
  viewport: { width: number; height: number },
  padding = 60,
): { scale: number; offsetX: number; offsetY: number } | null {
  const bounds = boundsOf(
    ids.flatMap((id) => findNode(doc, id) ?? []),
    doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric',
  );
  return bounds ? zoomToFit(bounds, viewport, padding) : null;
}
