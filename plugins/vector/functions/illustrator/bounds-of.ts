import type { Rect } from './artboard-view';
import { type BoundsMode, nodeBounds, type VectorNode } from './model';

export function boundsOf(nodes: VectorNode[], mode: BoundsMode = 'geometric'): Rect | null {
  const visible = nodes.filter((n) => n.visible);
  if (visible.length === 0) return null;
  const boxes = visible.map((n) => nodeBounds(n, mode)).filter((b) => b.width > 0 || b.height > 0);
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const round3 = (v: number) => Math.round(v * 1000) / 1000;
  return {
    x: round3(x),
    y: round3(y),
    width: round3(Math.max(...boxes.map((b) => b.x + b.width)) - x),
    height: round3(Math.max(...boxes.map((b) => b.y + b.height)) - y),
  };
}
