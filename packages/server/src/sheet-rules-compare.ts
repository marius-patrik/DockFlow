import type { CellValue } from './sheet-calc';

export function compare(value: CellValue, operator: string, a: CellValue, b?: CellValue): boolean {
  const num = (v: CellValue) => (typeof v === 'number' ? v : Number(v));
  switch (operator) {
    case 'greaterThan':
      return num(value) > num(a);
    case 'lessThan':
      return num(value) < num(a);
    case 'greaterThanOrEqual':
      return num(value) >= num(a);
    case 'lessThanOrEqual':
      return num(value) <= num(a);
    case 'between':
      return num(value) >= num(a) && num(value) <= num(b ?? a);
    case 'notBetween':
      return num(value) < num(a) || num(value) > num(b ?? a);
    case 'equal':
      return String(value ?? '').toLowerCase() === String(a ?? '').toLowerCase();
    case 'notEqual':
      return String(value ?? '').toLowerCase() !== String(a ?? '').toLowerCase();
    default:
      return false;
  }
}
