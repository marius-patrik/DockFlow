import { isValidCellStyleName } from './is-valid-cell-style-name';

export function normalizeCellStyleName(name: string): string {
  const trimmed = name.trim();
  if (!isValidCellStyleName(trimmed)) {
    throw new Error(`Invalid cell style name: ${name}`);
  }
  return trimmed;
}
