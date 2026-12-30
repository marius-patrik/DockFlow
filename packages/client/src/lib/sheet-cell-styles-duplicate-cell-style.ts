import type { SheetCellStyle, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { findCellStyle } from './find-cell-style';
import { normalizeCellStyleName } from './normalize-cell-style-name';
import { materialise } from './sheet-cell-styles-materialise';
import { styleFormat } from './sheet-cell-styles-style-format';
import { uniquifiedName } from './sheet-cell-styles-uniquified-name';

export function duplicateCellStyle(
  workbook: SheetWorkbook,
  options: { sourceName: string; name?: string | undefined },
): { workbook: SheetWorkbook; name: string; style: SheetCellStyle } {
  const source = findCellStyle(workbook, normalizeCellStyleName(options.sourceName));
  if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
  const base = options.name ? normalizeCellStyleName(options.name) : `${source.name} Copy`;
  const next = structuredClone(workbook);
  const name = uniquifiedName(next, base);
  const stored = materialise(next, {
    name,
    category: source.category ?? 'custom',
    format: styleFormat(source),
    ...(source.protection ? { protection: structuredClone(source.protection) } : {}),
  });
  return { workbook: next, name, style: structuredClone(stored) };
}
