import { UNIT_TO_PT } from './preferences';

export function convertUnit(value: number, from: string, to: string): number {
  const a = UNIT_TO_PT[from];
  const b = UNIT_TO_PT[to];
  if (!a || !b || !Number.isFinite(value)) return value;
  return (value * a) / b;
}
