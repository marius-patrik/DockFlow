import { type InsertTableSpec, PX_PER_CM, WINDOW_WIDTH_CM } from './insert-tables';

/** Column width in px for an AutoFit behaviour; null = auto layout. */
export function autoFitColumnWidthPx(spec: InsertTableSpec): number | null {
  if (spec.autoFit === 'contents') return null;
  if (spec.autoFit === 'window') return Math.round((WINDOW_WIDTH_CM / spec.columns) * PX_PER_CM);
  return Math.round(spec.fixedColumnWidthCm * PX_PER_CM);
}
