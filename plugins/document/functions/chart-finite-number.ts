import { clamp } from './chart-clamp';

export function finiteNumber(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? clamp(n, -1e9, 1e9) : fallback;
}
