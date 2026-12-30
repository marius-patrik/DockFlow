import { scalarAt } from './scalar-at';
import type { SList } from './sexpr';

export const num = (node: SList | undefined, index: number, fallback = 0): number => {
  const value = node ? Number(scalarAt(node, index)) : Number.NaN;
  return Number.isFinite(value) ? value : fallback;
};
