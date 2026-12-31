import type { Rect } from './artboard-view';
import { nodeBounds, type VectorDocument } from './model';
import type { SnapHint } from './transform-system';

/**
 * Snap candidates for a moving bounds rect against other nodes + artboards:
 * centre/edge alignment within `threshold`, plus intersection points of
 * other objects' centre lines.
 */
export function transformSnapHints(
  doc: VectorDocument,
  moving: Rect,
  excludeIds: string[],
  threshold = 4,
): SnapHint[] {
  const exclude = new Set(excludeIds);
  const lines: { axis: 'x' | 'y'; position: number; kind: SnapHint['kind'] }[] = [];
  const addRect = (r: Rect) => {
    lines.push(
      { axis: 'x', position: r.x, kind: 'edge' },
      { axis: 'x', position: r.x + r.width / 2, kind: 'centre' },
      { axis: 'x', position: r.x + r.width, kind: 'edge' },
      { axis: 'y', position: r.y, kind: 'edge' },
      { axis: 'y', position: r.y + r.height / 2, kind: 'centre' },
      { axis: 'y', position: r.y + r.height, kind: 'edge' },
    );
  };
  for (const node of doc.nodes) if (!exclude.has(node.id)) addRect(nodeBounds(node));
  for (const board of doc.artboards) addRect(board);
  const probes = {
    x: [moving.x, moving.x + moving.width / 2, moving.x + moving.width],
    y: [moving.y, moving.y + moving.height / 2, moving.y + moving.height],
  };
  const hints: SnapHint[] = [];
  for (const line of lines) {
    for (const probe of probes[line.axis]) {
      const delta = line.position - probe;
      if (Math.abs(delta) <= threshold)
        hints.push({ axis: line.axis, position: line.position, kind: line.kind, delta });
    }
  }
  // Intersection of an x centre line with a y centre line counts double.
  const xs = new Set(
    lines.filter((l) => l.axis === 'x' && l.kind === 'centre').map((l) => l.position),
  );
  const ys = new Set(
    lines.filter((l) => l.axis === 'y' && l.kind === 'centre').map((l) => l.position),
  );
  for (const hint of hints)
    if (
      hint.kind === 'centre' &&
      (hint.axis === 'x'
        ? ys.size > 0 && xs.has(hint.position)
        : xs.size > 0 && ys.has(hint.position))
    )
      hint.kind = 'intersection';
  return hints.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
}
