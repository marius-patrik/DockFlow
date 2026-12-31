import { inkBounds } from '@dockflow/lib/ink-bounds';
import { simplifyInk } from '@dockflow/lib/simplify-ink';
import type { InkPoint, RecognisedShape } from '@dockflow/lib/slide/slide-ink';
import { strokeLengthIn } from '@dockflow/lib/stroke-length-in';

/** Ink to Shape: classify a stroke. Open near-straight → line; closed
 * with 3 corners → triangle, 4 → rect, smooth closed → ellipse. */
export function recogniseInk(points: InkPoint[]): RecognisedShape | null {
  if (points.length < 2) return null;
  const b = inkBounds(points);
  const diag = Math.hypot(b.w, b.h);
  if (diag < 0.15) return null;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const closed = Math.hypot(last.x - first.x, last.y - first.y) < diag * 0.25;
  if (!closed) {
    const straightness =
      strokeLengthIn(points) / Math.max(0.01, Math.hypot(last.x - first.x, last.y - first.y));
    return straightness < 1.15 ? 'line' : null;
  }
  // Count corners: direction changes > 50° on a coarse simplification.
  let coarse = simplifyInk(points, diag * 0.06);
  // Drop the near-duplicate closing point, then count corners wrapping.
  if (
    coarse.length > 2 &&
    Math.hypot(
      (coarse[coarse.length - 1]?.x ?? 0) - (coarse[0]?.x ?? 0),
      (coarse[coarse.length - 1]?.y ?? 0) - (coarse[0]?.y ?? 0),
    ) <
      diag * 0.1
  )
    coarse = coarse.slice(0, -1);
  let corners = 0;
  for (let i = 0; i < coarse.length; i++) {
    const prev = coarse[(i + coarse.length - 1) % coarse.length]!;
    const next = coarse[(i + 1) % coarse.length]!;
    const v1 = { x: (coarse[i]?.x ?? 0) - prev.x, y: (coarse[i]?.y ?? 0) - prev.y };
    const v2 = { x: next.x - (coarse[i]?.x ?? 0), y: next.y - (coarse[i]?.y ?? 0) };
    const m1 = Math.hypot(v1.x, v1.y);
    const m2 = Math.hypot(v2.x, v2.y);
    if (m1 === 0 || m2 === 0) continue;
    const cos = (v1.x * v2.x + v1.y * v2.y) / (m1 * m2);
    if (cos < 0.64) corners++;
  }
  if (corners === 3) return 'triangle';
  if (corners >= 4) return 'rect';
  return 'ellipse';
}
