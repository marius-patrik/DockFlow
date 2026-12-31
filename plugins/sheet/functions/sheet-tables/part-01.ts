import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { SheetTable, SheetTableColumn } from '../sheet-model';

export type TableTotalFunction = NonNullable<SheetTableColumn['totalFunction']>;

export interface TableInfo {
  name: string;
  sheetName: string;
  range: string;
  headerRow: boolean;
  totalRow: boolean;
  styleId: string;
  options: SheetTable['options'];
  columns: SheetTableColumn[];
  dataRows: number;
}

export const SUBTOTAL_CODES: Record<Exclude<TableTotalFunction, 'none' | 'custom'>, number> = {
  average: 101,
  countNums: 102,
  count: 103,
  max: 104,
  min: 105,
  stdDev: 107,
  var: 110,
  sum: 109,
};

export interface CreateTableOptions {
  sheetName?: string | undefined;
  range: string;
  hasHeaders?: boolean | undefined;
  name?: string | undefined;
  styleId?: string | undefined;
  options?: PartialUndefined<SheetTable['options']> | undefined;
}

export type TableItem = 'all' | 'data' | 'headers' | 'totals' | 'thisRow';
