import type { DimensionPayload } from '@dockflow/lib/pcb/board';
import { clamp } from '@dockflow/lib/pcb/board-graphics/clamp';
import { point } from '@dockflow/lib/pcb/board-graphics/point';

export function normalizeDimension(input: unknown): DimensionPayload {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    kind: ['aligned', 'orthogonal', 'leader', 'radial', 'angular'].includes(String(raw.kind))
      ? (raw.kind as DimensionPayload['kind'])
      : 'aligned',
    height: clamp(Number(raw.height) || 5, -1000, 1000),
    units: ['mm', 'mil', 'inch'].includes(String(raw.units))
      ? (raw.units as DimensionPayload['units'])
      : 'mm',
    precision: Math.round(clamp(Number(raw.precision ?? 2), 0, 6)),
    ...(typeof raw.prefix === 'string' && raw.prefix ? { prefix: raw.prefix.slice(0, 50) } : {}),
    ...(typeof raw.suffix === 'string' && raw.suffix ? { suffix: raw.suffix.slice(0, 50) } : {}),
    textPosition: ['middle', 'start', 'end'].includes(String(raw.textPosition))
      ? (raw.textPosition as DimensionPayload['textPosition'])
      : 'middle',
    arrowLength: clamp(Number(raw.arrowLength) || 1.5, 0.1, 20),
    ...(raw.axis === 'y' ? { axis: 'y' as const } : {}),
    ...(raw.third ? { third: point(raw.third) } : {}),
  };
}
