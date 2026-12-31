import { boundingBoxHandles } from './bounding-box-handles';
import { boundsOf } from './bounds-of';
import type { SelectionOverlay } from './direct-selection';
import { refKey } from './direct-selection-ref-key';
import type { VectorDocument } from './model';
import type { AnchorRef } from './selection';
import { findNode } from './selection-find-node';
import type { BoundsHandle } from './selection-transform';

/**
 * Render model for the selection overlay: bounding box + handles +
 * rotate zones for the object selection, anchor filled/hollow states,
 * handle lines and segment highlights for direct selection.
 */
export function selectionOverlay(
  doc: VectorDocument,
  ids: string[],
  anchorSelection: AnchorRef[] = [],
): SelectionOverlay {
  const chosen = new Set(anchorSelection.map(refKey));
  const nodes = ids.flatMap((id) => findNode(doc, id) ?? []);
  const bounds = boundsOf(nodes, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
  const handles = bounds ? boundingBoxHandles(bounds) : [];
  const rotateZones = bounds
    ? (['nw', 'ne', 'se', 'sw'] as BoundsHandle[]).map((corner) => {
        const point = handles.find((h) => h.handle === corner)?.point ?? {
          x: bounds.x,
          y: bounds.y,
        };
        const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
        const dx = point.x - centre.x;
        const dy = point.y - centre.y;
        const length = Math.hypot(dx, dy) || 1;
        return {
          corner,
          point: { x: point.x + (dx / length) * 14, y: point.y + (dy / length) * 14 },
        };
      })
    : [];
  const anchors: SelectionOverlay['anchors'] = [];
  const handleLines: SelectionOverlay['handleLines'] = [];
  const segments: SelectionOverlay['segments'] = [];
  const overlayIds = new Set([...ids, ...anchorSelection.map((r) => r.nodeId)]);
  for (const id of overlayIds) {
    const node = findNode(doc, id);
    if (node?.kind !== 'path') continue;
    node.subpaths.forEach((sp, s) => {
      sp.anchors.forEach((anchor, i) => {
        const ref = { nodeId: id, subpath: s, anchor: i };
        const selected = chosen.has(refKey(ref));
        anchors.push({
          ref,
          point: anchor.point,
          selected,
          inHandle: anchor.inHandle,
          outHandle: anchor.outHandle,
        });
        if (selected) {
          if (anchor.inHandle) handleLines.push({ anchor: anchor.point, handle: anchor.inHandle });
          if (anchor.outHandle)
            handleLines.push({ anchor: anchor.point, handle: anchor.outHandle });
        }
        const nextIndex = i + 1 < sp.anchors.length ? i + 1 : sp.closed ? 0 : -1;
        if (nextIndex >= 0 && nextIndex !== i) {
          const nextSelected = chosen.has(refKey({ nodeId: id, subpath: s, anchor: nextIndex }));
          segments.push({
            a: anchor.point,
            b: sp.anchors[nextIndex]?.point ?? anchor.point,
            highlighted: selected || nextSelected,
            bothEnds: selected && nextSelected,
          });
        }
      });
    });
  }
  return { bounds, handles, rotateZones, anchors, handleLines, segments };
}
