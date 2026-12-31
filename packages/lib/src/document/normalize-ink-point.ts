import type { InkPoint } from '@dockflow/lib/document/draw';
import { clamp } from '@dockflow/lib/document/draw-clamp';

export function normalizeInkPoint(raw: unknown): InkPoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const x = Number(p.x);
  const y = Number(p.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: clamp(x, -100, 500),
    y: clamp(y, -100, 500),
    pressure: clamp(Number(p.pressure ?? 0.5), 0.05, 1),
    t: clamp(Number(p.t ?? 0), 0, 3_600_000),
  };
}
