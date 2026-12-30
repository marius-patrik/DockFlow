import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import {
  officeTheme,
  type SheetTheme,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { applyThemeToWorkbook } from './apply-theme-to-workbook';

export function customised(workbook: SheetWorkbook, patch: PartialUndefined<SheetTheme>) {
  const current = workbook.theme ?? officeTheme();
  const next: SheetTheme = {
    ...current,
    ...omitUndefined(patch),
    colors: { ...current.colors, ...(patch.colors ?? {}) },
    name:
      patch.name ??
      (current.name.endsWith(' (custom)') ? current.name : `${current.name} (custom)`),
  };
  return applyThemeToWorkbook(workbook, next);
}
