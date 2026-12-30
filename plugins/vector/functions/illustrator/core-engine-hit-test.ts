import { boundsOf } from './core-engine-bounds-of';
import { flattenNodes } from './core-engine-flatten-nodes';
import { num } from './core-engine-num';

/** Topmost visible object under a point; tolerance scales with zoom. */
export function hitTest(doc: unknown, x: number, y: number, zoom = 1, tolerancePx = 4) {
  const tol = Math.max(0, num(tolerancePx, 4)) / Math.max(0.01, num(zoom, 1) || 1);
  const flat = flattenNodes(doc);
  for (let i = flat.length - 1; i >= 0; i--) {
    const f = flat[i];
    if (f === undefined) continue;
    if (!f.visible) continue;
    const b = boundsOf(f.node);
    if (x >= b.x - tol && x <= b.x + b.width + tol && y >= b.y - tol && y <= b.y + b.height + tol) {
      return { id: f.id, kind: f.kind, name: f.name, locked: f.locked, tolerance: tol };
    }
  }
  return { id: '', kind: '', name: '', locked: false, tolerance: tol };
}
