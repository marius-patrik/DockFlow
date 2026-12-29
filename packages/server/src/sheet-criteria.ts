import type { CellValue } from './sheet-calc';

/** Excel criteria matching (SUMIF/COUNTIF/…) and serial-date helpers. */
export function cellToText(value: CellValue): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

export function matchesCriteria(value: CellValue, criteria: CellValue): boolean {
  if (typeof criteria === 'number' || typeof criteria === 'boolean') return value === criteria;
  const text = String(criteria ?? '');
  const m = /^(<>|<=|>=|=|<|>)(.*)$/.exec(text);
  if (m) {
    const rhsRaw = m[2] ?? '';
    const rhsNum = Number(rhsRaw);
    const cmp =
      typeof value === 'number' && rhsRaw !== '' && !Number.isNaN(rhsNum)
        ? value - rhsNum
        : cellToText(value).localeCompare(rhsRaw, undefined, { sensitivity: 'base' });
    switch (m[1]) {
      case '=':
        return cmp === 0;
      case '<>':
        return cmp !== 0;
      case '<':
        return cmp < 0;
      case '>':
        return cmp > 0;
      case '<=':
        return cmp <= 0;
      default:
        return cmp >= 0;
    }
  }
  if (/[*?]/.test(text)) {
    const re = new RegExp(
      '^' +
        text
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '.*')
          .replace(/\?/g, '.') +
        '$',
      'i',
    );
    return re.test(cellToText(value));
  }
  const n = Number(text);
  if (typeof value === 'number' && text !== '' && !Number.isNaN(n)) return value === n;
  return cellToText(value).toLowerCase() === text.toLowerCase();
}
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
export function excelSerialToDate(serial: number) {
  return new Date(EXCEL_EPOCH + serial * 86400000);
}
export function dateToExcelSerial(d: Date) {
  return (d.getTime() - EXCEL_EPOCH) / 86400000;
}
