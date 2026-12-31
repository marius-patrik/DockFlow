import { EXCEL_EPOCH } from './sheet-criteria';

export function excelSerialToDate(serial: number) {
  return new Date(EXCEL_EPOCH + serial * 86400000);
}
