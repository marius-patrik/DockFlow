/* Sheet data profiling (Data > Get & Transform): the pure engine
 * behind Power Query's column quality, column distribution and
 * column profile views. Given one column's values (or a whole
 * table) it reports how many cells are valid, errors and empty,
 * which values occur how often, and the numeric/text statistics
 * the profile pane shows. No UI, persistence or query execution
 * lives here; callers feed it the preview rows they already have. */

/** One cell value, matching the sheet model's cell value union.
 * `undefined` is a missing cell in a ragged row and counts empty. */
export type SheetDataValue = string | number | boolean | null | undefined;

export type SheetDataValueType = 'number' | 'text' | 'logical' | 'error' | 'empty';

/** Excel error literals, recognised case-insensitively. A query
 * error surfacing in a preview cell carries one of these. */
const ERROR_LITERALS = new Set([
  '#NULL!',
  '#DIV/0!',
  '#VALUE!',
  '#REF!',
  '#NAME?',
  '#NUM!',
  '#N/A',
  '#GETTING_DATA',
  '#SPILL!',
  '#CALC!',
  '#FIELD!',
  '#BLOCKED!',
  '#UNKNOWN!',
  '#CONNECT!',
  '#BUSY!',
  '#PYTHON!',
]);

export function sheetDataValueType(value: SheetDataValue): SheetDataValueType {
  if (value === null || value === undefined || value === '') return 'empty';
  if (typeof value === 'number') return Number.isFinite(value) ? 'number' : 'error';
  if (typeof value === 'boolean') return 'logical';
  return ERROR_LITERALS.has(value.trim().toUpperCase()) ? 'error' : 'text';
}

export interface SheetColumnDistributionEntry {
  value: string | number | boolean;
  count: number;
  /** Share of the column's rows, 0..1. */
  share: number;
}

export interface SheetColumnNumericProfile {
  count: number;
  sum: number;
  min: number;
  max: number;
  average: number;
  median: number;
  /** Sample standard deviation (Excel STDEV.S); null under 2 values. */
  standardDeviation: number | null;
}

export interface SheetColumnTextProfile {
  count: number;
  minLength: number;
  maxLength: number;
  averageLength: number;
}

export interface SheetColumnProfile {
  name: string;
  rowCount: number;
  /** Column quality: valid + error + empty always sums to rowCount. */
  validCount: number;
  errorCount: number;
  emptyCount: number;
  validShare: number;
  errorShare: number;
  emptyShare: number;
  /** Distinct valid values, and how many of them occur exactly once. */
  distinctCount: number;
  uniqueCount: number;
  typeCounts: Record<SheetDataValueType, number>;
  /** Most frequent valid values first; ties break by value so the
   * order is deterministic. Capped at the requested limit, with
   * the rows beyond the cap totalled in `distributionOtherCount`. */
  distribution: SheetColumnDistributionEntry[];
  distributionOtherCount: number;
  numeric: SheetColumnNumericProfile | null;
  text: SheetColumnTextProfile | null;
}

export interface SheetColumnProfileOptions {
  /** Max distribution entries returned. Default 100. */
  distributionLimit?: number;
}

function compareValues(a: string | number | boolean, b: string | number | boolean): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const left = String(a);
  const right = String(b);
  if (left !== right) return left < right ? -1 : 1;
  return typeof a < typeof b ? -1 : typeof a > typeof b ? 1 : 0;
}

function numericProfile(numbers: number[]): SheetColumnNumericProfile | null {
  if (numbers.length === 0) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const sum = numbers.reduce((total, value) => total + value, 0);
  const average = sum / numbers.length;
  const middle = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? (sorted[middle] as number)
      : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
  const standardDeviation =
    numbers.length < 2
      ? null
      : Math.sqrt(
          numbers.reduce((total, value) => total + (value - average) ** 2, 0) /
            (numbers.length - 1),
        );
  return {
    count: numbers.length,
    sum,
    min: sorted[0] as number,
    max: sorted[sorted.length - 1] as number,
    average,
    median,
    standardDeviation,
  };
}

function textProfile(texts: string[]): SheetColumnTextProfile | null {
  if (texts.length === 0) return null;
  const lengths = texts.map((value) => value.length);
  return {
    count: texts.length,
    minLength: Math.min(...lengths),
    maxLength: Math.max(...lengths),
    averageLength: lengths.reduce((total, value) => total + value, 0) / lengths.length,
  };
}

/** Profile one column. Empty means null/undefined/'' (a whitespace
 * string is text, as in Power Query); errors are the Excel error
 * literals plus non-finite numbers. Distribution, distinct and
 * unique counts cover valid values only. */
export function profileSheetColumn(
  name: string,
  values: readonly SheetDataValue[],
  options: SheetColumnProfileOptions = {},
): SheetColumnProfile {
  const rowCount = values.length;
  const typeCounts: Record<SheetDataValueType, number> = {
    number: 0,
    text: 0,
    logical: 0,
    error: 0,
    empty: 0,
  };
  const frequencies = new Map<string, { value: string | number | boolean; count: number }>();
  const numbers: number[] = [];
  const texts: string[] = [];
  for (const value of values) {
    const type = sheetDataValueType(value);
    typeCounts[type] += 1;
    if (type === 'empty' || type === 'error') continue;
    const valid = value as string | number | boolean;
    const key = `${typeof valid}:${String(valid)}`;
    const entry = frequencies.get(key);
    if (entry) entry.count += 1;
    else frequencies.set(key, { value: valid, count: 1 });
    if (type === 'number') numbers.push(valid as number);
    else if (type === 'text') texts.push(valid as string);
  }
  const validCount = typeCounts.number + typeCounts.text + typeCounts.logical;
  const share = (count: number) => (rowCount === 0 ? 0 : count / rowCount);
  const ranked = [...frequencies.values()].sort(
    (a, b) => b.count - a.count || compareValues(a.value, b.value),
  );
  const limit = Math.max(0, Math.floor(options.distributionLimit ?? 100));
  const distribution = ranked.slice(0, limit).map((entry) => ({
    value: entry.value,
    count: entry.count,
    share: share(entry.count),
  }));
  return {
    name,
    rowCount,
    validCount,
    errorCount: typeCounts.error,
    emptyCount: typeCounts.empty,
    validShare: share(validCount),
    errorShare: share(typeCounts.error),
    emptyShare: share(typeCounts.empty),
    distinctCount: frequencies.size,
    uniqueCount: ranked.filter((entry) => entry.count === 1).length,
    typeCounts,
    distribution,
    distributionOtherCount: ranked.slice(limit).reduce((total, entry) => total + entry.count, 0),
    numeric: numericProfile(numbers),
    text: textProfile(texts),
  };
}

/** Profile every column of a table in header order. Rows shorter
 * than the header count their missing cells empty; cells beyond
 * the header are ignored, so each profile's rowCount is the row
 * count of the table. */
export function profileSheetTable(
  columns: readonly string[],
  rows: readonly (readonly SheetDataValue[])[],
  options: SheetColumnProfileOptions = {},
): SheetColumnProfile[] {
  return columns.map((name, index) =>
    profileSheetColumn(
      name,
      rows.map((row) => row[index]),
      options,
    ),
  );
}
