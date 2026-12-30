import { findCellStyle } from './find-cell-style';
import { normalizeCellStyleName } from './normalize-cell-style-name';
import { materialise } from './sheet-cell-styles-materialise';
import { reapplyToAssigned } from './sheet-cell-styles-reapply-to-assigned';
import { storeStyle } from './sheet-cell-styles-store-style';
import { styleFormat } from './sheet-cell-styles-style-format';
import type { SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import { type SheetCellStyle, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function upsertCellStyle(
  workbook: SheetWorkbook,
  options: {
    name: string;
    format?: SheetFormatPatch | undefined;
    protection?: { locked?: boolean | undefined; hidden?: boolean | undefined } | undefined;
    sourceName?: string | undefined;
    category?: string | undefined;
  },
): { workbook: SheetWorkbook; style: SheetCellStyle; created: boolean; reapplied: number } {
  const name = normalizeCellStyleName(options.name);
  const next = structuredClone(workbook);
  if (options.sourceName) {
    // Duplicate: source must exist, target name must be free.
    const source = findCellStyle(next, normalizeCellStyleName(options.sourceName));
    if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
    if (findCellStyle(next, name)) throw new Error(`Cell style already exists: ${name}`);
    const protection = options.protection ?? source.protection;
    const copy: SheetCellStyle = {
      name,
      category: options.category ?? 'custom',
      format: structuredClone(options.format ?? styleFormat(source)),
      ...(protection ? { protection: structuredClone(protection) } : {}),
    };
    const stored = materialise(next, copy);
    return { workbook: next, style: structuredClone(stored), created: true, reapplied: 0 };
  }
  const existing = findCellStyle(next, name);
  const protection = options.protection ?? existing?.protection;
  const definition: SheetCellStyle = {
    name: existing?.name ?? name,
    ...(existing?.builtIn ? { builtIn: true } : {}),
    category: options.category ?? existing?.category ?? 'custom',
    format: structuredClone(options.format ?? (existing ? styleFormat(existing) : {})),
    ...(protection ? { protection: structuredClone(protection) } : {}),
  };
  const stored = materialise(next, definition);
  stored.name = definition.name;
  stored.category = definition.category;
  if (definition.builtIn) stored.builtIn = true;
  else delete stored.builtIn;
  stored.format = definition.format;
  if (definition.protection) stored.protection = definition.protection;
  else delete stored.protection;
  storeStyle(next, stored);
  const reapplied = reapplyToAssigned(next, stored);
  return {
    workbook: next,
    style: structuredClone(stored),
    created: !existing,
    reapplied,
  };
}
