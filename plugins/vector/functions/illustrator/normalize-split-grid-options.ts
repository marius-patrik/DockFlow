import { defaultSplitGridOptions } from './default-split-grid-options';
import type { SplitGridOptions } from './path-operations';

export function normalizeSplitGridOptions(input: unknown): SplitGridOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const defaults = defaultSplitGridOptions();
  const int = (value: unknown, fallback: number) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(100, Math.max(1, n)) : fallback;
  };
  const size = (value: unknown) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.min(100000, n) : undefined;
  };
  const gutter = (value: unknown) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(10000, Math.max(0, n)) : 0;
  };
  return {
    rows: int(raw.rows, defaults.rows),
    columns: int(raw.columns, defaults.columns),
    rowGutter: gutter(raw.rowGutter),
    columnGutter: gutter(raw.columnGutter),
    totalWidth: size(raw.totalWidth),
    totalHeight: size(raw.totalHeight),
    addGuides: raw.addGuides === true,
  };
}
