import type { DistributeAxis, DistributeOptions, Entry, Rect } from './align-system';
import { applyMoves } from './align-system-apply-moves';
import { entries } from './align-system-entries';
import { referenceRect } from './align-system-reference-rect';
import { snapDelta } from './align-system-snap-delta';
import type { VectorDocument } from './model';

export function distributeObjects(
  doc: VectorDocument,
  nodeIds: string[],
  axis: DistributeAxis,
  options: DistributeOptions = {},
): { document: VectorDocument; movedIds: string[]; gap: number | null } {
  const list = entries(doc, nodeIds, options.bounds ?? 'geometric');
  if (list.length < 2) return { document: doc, movedIds: [], gap: null };
  const horizontal = axis === 'horizontal';
  const start = (r: Rect) => (horizontal ? r.x : r.y);
  const size = (r: Rect) => (horizontal ? r.width : r.height);
  const ordered = [...list].sort((a, b) => start(a.rect) - start(b.rect));
  const moves = new Map<string, { dx: number; dy: number }>();
  const place = (entry: Entry, targetStart: number) => {
    const delta = targetStart - start(entry.rect);
    moves.set(
      entry.node.id,
      snapDelta(entry.rect, horizontal ? delta : 0, horizontal ? 0 : delta, options.pixelGrid),
    );
  };

  if (options.spacing !== undefined && Number.isFinite(options.spacing)) {
    // Fixed spacing: anchor at the key object (or first), lay out in order.
    const anchorIndex = Math.max(
      0,
      ordered.findIndex((e) => e.node.id === options.keyNodeId),
    );
    const anchor = ordered[anchorIndex];
    if (!anchor) return { document: doc, movedIds: [], gap: options.spacing };
    let cursor = start(anchor.rect) + size(anchor.rect);
    for (let i = anchorIndex + 1; i < ordered.length; i++) {
      const entry = ordered[i];
      if (!entry) continue;
      const target = cursor + options.spacing;
      place(entry, target);
      cursor = target + size(entry.rect);
    }
    cursor = start(anchor.rect);
    for (let i = anchorIndex - 1; i >= 0; i--) {
      const entry = ordered[i];
      if (!entry) continue;
      const target = cursor - options.spacing - size(entry.rect);
      place(entry, target);
      cursor = target;
    }
    return { ...applyMoves(doc, moves), gap: options.spacing };
  }

  const reference = options.target === 'artboard' ? referenceRect(doc, list, options) : null;
  const firstEntry = ordered[0];
  const lastEntry = ordered[ordered.length - 1];
  if (!firstEntry || !lastEntry) return { document: doc, movedIds: [], gap: null };
  const spanStart = reference ? start(reference) : start(firstEntry.rect);
  const spanEnd = reference
    ? start(reference) + size(reference)
    : start(lastEntry.rect) + size(lastEntry.rect);

  if ((options.by ?? 'edges') === 'centres') {
    const first = reference ? spanStart : start(firstEntry.rect) + size(firstEntry.rect) / 2;
    const last = reference ? spanEnd : start(lastEntry.rect) + size(lastEntry.rect) / 2;
    const step = ordered.length > 1 ? (last - first) / (ordered.length - 1) : 0;
    ordered.forEach((entry, i) => {
      if (!reference && (i === 0 || i === ordered.length - 1)) return;
      place(entry, first + step * i - size(entry.rect) / 2);
    });
    return { ...applyMoves(doc, moves), gap: step };
  }

  // Equal gaps between facing edges across the span.
  const totalSize = ordered.reduce((sum, e) => sum + size(e.rect), 0);
  const gap = (spanEnd - spanStart - totalSize) / (ordered.length - 1);
  let cursor = spanStart;
  for (const entry of ordered) {
    place(entry, cursor);
    cursor += size(entry.rect) + gap;
  }
  return { ...applyMoves(doc, moves), gap };
}
