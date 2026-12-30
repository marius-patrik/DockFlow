import type { Bounds } from './board-navigation';
import { centreOf } from './board-navigation-centre-of';

/** View fitting bounds into a viewport (px) with margin, scale clamped. */
export function zoomFit(
  bounds: Bounds,
  viewport: { width: number; height: number },
  marginPx = 24,
): { x: number; y: number; scale: number } {
  const w = Math.max(bounds.maxX - bounds.minX, 0.1);
  const h = Math.max(bounds.maxY - bounds.minY, 0.1);
  const scale = Math.min(
    Math.max((viewport.width - marginPx * 2) / w, 0.1),
    Math.max((viewport.height - marginPx * 2) / h, 0.1),
    100,
  );
  const [cx, cy] = centreOf(bounds);
  return { x: viewport.width / 2 - cx * scale, y: viewport.height / 2 - cy * scale, scale };
}
