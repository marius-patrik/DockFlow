import type { SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import {
  BUILTIN_CELL_STYLES,
  type CellStyleEntry,
} from '@dockflow/plugin-sheet/functions/sheet-styles';
import { sameName } from './sheet-styles-same-name';

export function cellStyleCatalogue(workbook?: SheetWorkbook): { styles: CellStyleEntry[] } {
  const custom = workbook?.cellStyles ?? [];
  const styles: CellStyleEntry[] = BUILTIN_CELL_STYLES.map((builtin) => {
    const override = custom.find((c) => sameName(c.name, builtin.name));
    return {
      name: builtin.name,
      category: builtin.category,
      builtin: true,
      overridden: Boolean(override),
      patch:
        override &&
        (Object.keys(override.patch ?? {}).length || Object.keys(override.format ?? {}).length)
          ? ((override.patch ?? override.format) as SheetFormatPatch)
          : builtin.patch,
      ...(override?.protection ? { protection: override.protection } : {}),
    };
  });
  for (const entry of custom) {
    if (BUILTIN_CELL_STYLES.some((b) => sameName(b.name, entry.name))) continue;
    styles.push({
      name: entry.name,
      category: entry.category ?? 'Custom',
      builtin: false,
      overridden: false,
      patch: (entry.patch ?? entry.format ?? {}) as SheetFormatPatch,
      ...(entry.protection ? { protection: entry.protection } : {}),
    });
  }
  return { styles };
}
