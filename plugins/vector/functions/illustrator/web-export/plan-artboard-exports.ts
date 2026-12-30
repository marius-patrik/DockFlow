import type { ExportFormatRow, VectorDocument } from '../model';
import { defaultExportRows } from './default-export-rows';
import { exportFilename } from './export-filename';
import { resolveExportSize } from './resolve-export-size';
import type { PlannedExport } from './web-export-types';

export function planArtboardExports(
  doc: VectorDocument,
  rowsByArtboard: Record<string, ExportFormatRow[]>,
  template = '{artboard}',
  date = new Date().toISOString().slice(0, 10),
): PlannedExport[] {
  const plans: PlannedExport[] = [];
  for (const board of doc.artboards) {
    for (const row of rowsByArtboard[board.id] ?? rowsByArtboard['*'] ?? defaultExportRows()) {
      const size = resolveExportSize(board, row);
      plans.push({
        targetName: board.name,
        kind: 'artboard',
        x: board.x,
        y: board.y,
        width: board.width,
        height: board.height,
        row,
        size,
        filename: exportFilename(
          template,
          {
            artboard: board.name,
            name: board.name,
            scale: `${row.scale}x`,
            format: row.format,
            width: size.width,
            height: size.height,
            date,
          },
          row,
        ),
      });
    }
  }
  return plans;
}
