import { MAX_CATEGORIES, MAX_SERIES } from './chart';
import { finiteNumber } from './chart-finite-number';

/**
 * Parse pasted/linked sheet text: first row is series names (first
 * cell ignored), following rows are category + values. Tabs or
 * commas separate; JSON arrays of rows are accepted too.
 */
export function parseChartDataText(source: string): {
  categories: string[];
  series: { name: string; values: number[] }[];
} | null {
  const trimmed = source.trim();
  if (!trimmed) return null;
  let rows: string[][];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!Array.isArray(parsed)) return null;
      rows = parsed.map((row) =>
        Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : [String(row ?? '')],
      );
    } catch {
      // Not JSON chart data: the caller falls back to delimited rows.
      return null;
    }
  } else {
    const separator = trimmed.includes('\t') ? '\t' : ',';
    rows = source
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => line.split(separator).map((cell) => cell.trim().replace(/^"|"$/g, '')));
  }
  if (rows.length < 2 || rows[0]!.length < 2) return null;
  const seriesNames = rows[0]!.slice(1, MAX_SERIES + 1);
  const dataRows = rows.slice(1, MAX_CATEGORIES + 1);
  return {
    categories: dataRows.map((row, index) => row[0] || `Category ${index + 1}`),
    series: seriesNames.map((name, seriesIndex) => ({
      name: name || `Series ${seriesIndex + 1}`,
      values: dataRows.map((row) => finiteNumber(row[seriesIndex + 1]?.replace(',', '.'), 0)),
    })),
  };
}
