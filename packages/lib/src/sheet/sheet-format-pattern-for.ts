import { SHEET_NUMBER_FORMATS } from '@dockflow/lib/sheet/sheet-format';

export function patternFor(numberFormat: string): string {
  return SHEET_NUMBER_FORMATS.find((f) => f.id === numberFormat)?.pattern ?? numberFormat;
}
