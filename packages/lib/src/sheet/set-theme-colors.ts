import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { normalizeThemeHex } from '@dockflow/lib/sheet/normalize-theme-hex';
import type {
  SheetTheme,
  SheetThemeColorSlot,
  SheetWorkbook,
} from '@dockflow/lib/sheet/sheet-model';
import { customised } from '@dockflow/lib/sheet/sheet-themes-customised';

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
