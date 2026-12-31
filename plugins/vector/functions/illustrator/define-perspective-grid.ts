import type { PerspectiveGrid } from './model';
import { clamp } from './view-system-clamp';

/** Define Perspective Grid dialog validation: every field clamped sane. */
export function definePerspectiveGrid(
  grid: PerspectiveGrid,
  patch: Partial<PerspectiveGrid>,
): PerspectiveGrid {
  const next = { ...grid, ...patch };
  return {
    ...next,
    horizonY: clamp(next.horizonY, -10000, 10000),
    spacing: clamp(next.spacing, 4, 1000),
    scale: clamp(next.scale, 0.05, 20),
    viewingAngle: clamp(next.viewingAngle, 1, 179),
    viewingDistance: clamp(next.viewingDistance, 10, 100000),
    opacity: clamp(next.opacity, 0, 1),
    vanishingLeft: {
      x: clamp(next.vanishingLeft?.x ?? -400, -100000, 100000),
      y: clamp(next.vanishingLeft?.y ?? next.horizonY, -100000, 100000),
    },
    vanishingRight: {
      x: clamp(next.vanishingRight?.x ?? 1200, -100000, 100000),
      y: clamp(next.vanishingRight?.y ?? next.horizonY, -100000, 100000),
    },
    vanishingVertical: {
      x: clamp(next.vanishingVertical?.x ?? 400, -100000, 100000),
      y: clamp(next.vanishingVertical?.y ?? -900, -100000, 100000),
    },
  };
}
