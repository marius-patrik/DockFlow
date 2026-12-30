import { normalizeThemeHex } from './normalize-theme-hex';
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { type SheetTheme, type SheetThemeColorSlot, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { customised } from './sheet-themes-customised';

export function setThemeColors(
  workbook: SheetWorkbook,
  input: {
    colors: PartialUndefined<Record<SheetThemeColorSlot, string>>;
    name?: string | undefined;
  },
) {
  const colors: Partial<Record<SheetThemeColorSlot, string>> = {};
  for (const [slot, value] of Object.entries(input.colors)) {
    if (value === undefined) continue;
    const normalized = value ? normalizeThemeHex(value) : null;
    if (!normalized) throw new Error(`Invalid colour for ${slot}: ${value}`);
    colors[slot as SheetThemeColorSlot] = normalized;
  }
  return customised(workbook, { colors: colors as SheetTheme['colors'], name: input.name });
}
