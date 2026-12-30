import { EXCEL_EPOCH } from './sheet-criteria';

export function dateToExcelSerial(d: Date) {
  return (d.getTime() - EXCEL_EPOCH) / 86400000;
}
