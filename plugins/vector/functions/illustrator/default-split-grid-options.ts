import type { SplitGridOptions } from './path-operations';

export const defaultSplitGridOptions = (): SplitGridOptions => ({
  rows: 2,
  columns: 2,
  rowGutter: 0,
  columnGutter: 0,
  addGuides: false,
});
