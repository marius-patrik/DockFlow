import type { ExportFormatRow } from '../model';
import type { ExportSize } from './web-export-types';

/** Resolve one format row against a source box (0.5x/1x/2x/3x/custom, width/height/fit). */
export function resolveExportSize(
  source: { width: number; height: number },
  row: ExportFormatRow,
): ExportSize {
  const w = Math.max(1, source.width);
  const h = Math.max(1, source.height);
  let scale = row.scale > 0 ? row.scale : 1;
  if (row.scaleMode === 'width' && row.width) scale = row.width / w;
  else if (row.scaleMode === 'height' && row.height) scale = row.height / h;
  else if (row.scaleMode === 'fit' && (row.width || row.height)) {
    scale = Math.min(row.width ? row.width / w : Infinity, row.height ? row.height / h : Infinity);
  }
  scale = Math.min(16, Math.max(0.01, scale));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scale,
  };
}
