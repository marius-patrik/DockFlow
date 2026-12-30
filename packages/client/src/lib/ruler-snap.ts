import type { InkPoint } from '@dockflow/plugin-slide/functions/slide-ink';

/** Ruler: snap a drawn line to 15° increments; report angle + length. */
export function rulerSnap(
  from: InkPoint,
  to: InkPoint,
): { end: InkPoint; angleDeg: number; lengthIn: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthIn = Math.hypot(dx, dy);
  const snapped = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
  return {
    end: {
      ...to,
      x: from.x + lengthIn * Math.cos(snapped),
      y: from.y + lengthIn * Math.sin(snapped),
    },
    angleDeg: Math.round(((snapped * 180) / Math.PI + 360) % 360),
    lengthIn: Math.round(lengthIn * 100) / 100,
  };
}
