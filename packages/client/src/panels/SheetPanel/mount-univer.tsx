import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core';
import UniverPresetSheetsCoreEnUS from '@univerjs/preset-sheets-core/locales/en-US';
import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets';
import { type SheetWorkbook, sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { UniverHandle } from './use-sheet-panel';

export function mountUniver(container: HTMLElement, workbook: SheetWorkbook): UniverHandle {
  const { univer, univerAPI } = createUniver({
    locale: LocaleType.EN_US,
    locales: { [LocaleType.EN_US]: mergeLocales(UniverPresetSheetsCoreEnUS) },
    // No vendor header/toolbar: tools live in the global toolbar and
    // sheet sidebar sections. Formula bar + sheet tabs are content.
    presets: [UniverSheetsCorePreset({ container, header: false, toolbar: false })],
  });
  let current = univerAPI.createWorkbook(workbook as never);
  return {
    save: () => sheetWorkbookSchema.parse(current.save()),
    load: (next) => {
      const previous = current.getId();
      current = univerAPI.createWorkbook(next as never);
      univerAPI.disposeUnit(previous);
    },
    dispose: () => univer.dispose(),
  };
}
