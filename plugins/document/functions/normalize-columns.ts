import type { ColumnSettings } from '@dockflow/lib/document-types';
import { DEFAULT_COLUMNS } from './layout';
import { clamp } from './layout-clamp';

export function normalizeColumns(value: unknown): ColumnSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<ColumnSettings>;
  const count = Math.round(clamp(raw.count, 1, 1, 12));
  const widths = Array.isArray(raw.widthsCm)
    ? raw.widthsCm.slice(0, count).map((w) => clamp(w, 5, 1, 30))
    : [];
  return {
    count,
    spacingCm: clamp(raw.spacingCm, DEFAULT_COLUMNS.spacingCm, 0, 5),
    equalWidth: raw.equalWidth !== false,
    widthsCm: widths,
    lineBetween: raw.lineBetween === true,
  };
}
