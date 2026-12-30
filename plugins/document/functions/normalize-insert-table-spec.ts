import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { InsertTableSpec, TableAutoFit } from './insert-tables';
import { clampInt } from './insert-tables-clamp-int';

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Trust boundary for dialog / procedure input; junk repairs to defaults. */
export function normalizeInsertTableSpec(
  input: PartialUndefined<InsertTableSpec> | null | undefined,
): InsertTableSpec {
  const autoFit: TableAutoFit =
    input?.autoFit === 'contents' || input?.autoFit === 'window' ? input.autoFit : 'fixed';
  return {
    columns: clampInt(input?.columns, 1, 63, 3),
    rows: clampInt(input?.rows, 1, 500, 3),
    autoFit,
    fixedColumnWidthCm: clampNumber(input?.fixedColumnWidthCm, 0.5, 30, 2.5),
    rememberDimensions: input?.rememberDimensions === true,
  };
}
