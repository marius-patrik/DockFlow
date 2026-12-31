import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { customised } from '@dockflow/lib/sheet/sheet-themes-customised';

export function setThemeFonts(
  workbook: SheetWorkbook,
  input: {
    majorFont?: string | undefined;
    minorFont?: string | undefined;
    name?: string | undefined;
  },
) {
  return customised(workbook, {
    majorFont: input.majorFont?.trim() || undefined,
    minorFont: input.minorFont?.trim() || undefined,
    name: input.name,
  });
}
