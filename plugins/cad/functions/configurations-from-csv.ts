import type { CadConfiguration } from '../cad-types';
import { parseCsvRows } from './parse-csv-rows';

export function configurationsFromCsv(text: string): CadConfiguration[] {
  const rows = parseCsvRows(text);
  if (rows.length === 0) throw new Error('configuration CSV is empty');
  const header = rows[0]!.map((cell) => cell.trim());
  if (header[0]?.toLowerCase() !== 'name') {
    throw new Error('configuration CSV needs a name column first');
  }
  return rows.slice(1).map((row, index) => {
    const name = (row[0] ?? '').trim();
    if (!name) throw new Error(`configuration CSV row ${index + 2}: empty name`);
    const parameterValues: Record<string, number> = {};
    let partNumber: string | undefined;
    let suppressedFeatureIds: string[] = [];
    header.forEach((columnName, columnIndex) => {
      const cell = (row[columnIndex] ?? '').trim();
      if (columnIndex === 0 || cell === '') return;
      if (columnName === 'partNumber') {
        partNumber = cell;
      } else if (columnName === 'suppressed') {
        suppressedFeatureIds = cell
          .split(';')
          .map((id) => id.trim())
          .filter(Boolean);
      } else {
        const value = Number(cell);
        if (!Number.isFinite(value)) {
          throw new Error(`configuration CSV: ${name}.${columnName} "${cell}" is not a number`);
        }
        parameterValues[columnName] = value;
      }
    });
    return {
      id: `config-${index + 1}`,
      name,
      partNumber,
      parameterValues,
      suppressedFeatureIds,
    };
  });
}
