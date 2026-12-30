import type { LengthUnit } from './board-setup';

export function formatLength(mm: number, unit: LengthUnit): string {
  if (unit === 'mil') return `${(mm / 0.0254).toFixed(1)}mil`;
  if (unit === 'inch') return `${(mm / 25.4).toFixed(4)}in`;
  return `${mm.toFixed(3)}mm`;
}
