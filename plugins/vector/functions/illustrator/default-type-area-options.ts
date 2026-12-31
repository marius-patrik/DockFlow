import type { TypeAreaOptions } from './model';

export const defaultTypeAreaOptions = (): TypeAreaOptions => ({
  rows: 1,
  columns: 1,
  rowGutter: 12,
  columnGutter: 12,
  insetSpacing: 0,
  firstBaseline: 'ascent',
  firstBaselineMin: 0,
  autoSize: 'none',
  flow: 'columns-first',
});
