import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { type ForecastPreview, type ForecastSheetInput } from './sheet-forecast';
import { buildPreview } from './sheet-forecast-build-preview';

export function forecastPreview(
  workbook: SheetWorkbook,
  input: ForecastSheetInput,
): ForecastPreview {
  return buildPreview(workbook, input).preview;
}
