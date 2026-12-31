/**
 * Data > Outline & Subtotal engine (.agents/requirements/sheet-outline.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 * Excel model: detail rows/columns carry an outline level 1-7, the
 * summary row/column after (or before) a run carries a lower level,
 * collapsing a summary hides its contiguous deeper-level detail.
 */

export type OutlineAxis = 'rows' | 'columns';

export type SubtotalFunction =
  | 'average'
  | 'count'
  | 'countNums'
  | 'max'
  | 'min'
  | 'product'
  | 'stdDev'
  | 'stdDevP'
  | 'sum'
  | 'var'
  | 'varP';

/** SUBTOTAL 10x codes ignore manually hidden rows, as Excel writes. */
export const SUBTOTAL_CODES: Record<SubtotalFunction, number> = {
  average: 101,
  countNums: 102,
  count: 103,
  max: 104,
  min: 105,
  product: 106,
  stdDev: 107,
  stdDevP: 108,
  sum: 109,
  var: 110,
  varP: 111,
};

export interface OutlineGroup {
  axis: OutlineAxis;
  /** Summary row/column index that collapses the group. */
  summaryIndex: number;
  detailStart: number;
  detailEnd: number;
  level: number;
  collapsed: boolean;
}

export const AGGREGATE_FORMULA =
  /^=\s*(SUM|AVERAGE|COUNT|COUNTA|MAX|MIN|PRODUCT|SUBTOTAL|AGGREGATE)\s*\(\s*(?:\d+\s*,\s*)?(?:\d+\s*,\s*)?\$?([A-Z]{1,3})\$?(\d+)\s*:\s*\$?\2\$?(\d+)\s*\)$/i;

export interface SubtotalOptions {
  sheetName?: string | undefined;
  /** Data range including the header row. */
  range: string;
  groupByColumn: string | number;
  columns: (string | number)[];
  fn?: SubtotalFunction | undefined;
  replace?: boolean | undefined;
  pageBreakBetween?: boolean | undefined;
  summaryBelow?: boolean | undefined;
}

export { applySubtotals } from '@dockflow/lib/sheet/apply-subtotals';
export { autoOutline } from '@dockflow/lib/sheet/auto-outline';
export { clearOutline } from '@dockflow/lib/sheet/clear-outline';
export { groupRange } from '@dockflow/lib/sheet/group-range';
export { removeSubtotals } from '@dockflow/lib/sheet/remove-subtotals';
export { setGroupCollapsed } from '@dockflow/lib/sheet/set-group-collapsed';
export { setOutlineSettings } from '@dockflow/lib/sheet/set-outline-settings';
export { showOutlineLevel } from '@dockflow/lib/sheet/show-outline-level';
export { ungroupRange } from '@dockflow/lib/sheet/ungroup-range';
