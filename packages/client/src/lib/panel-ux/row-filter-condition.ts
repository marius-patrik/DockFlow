export const ROW_FILTER_OPERATORS = [
  'contains',
  'equals',
  'not-equals',
  'starts-with',
  'greater-than',
  'less-than',
  'is-null',
  'is-not-null',
] as const;

export type RowFilterOperator = (typeof ROW_FILTER_OPERATORS)[number];

export interface RowFilterCondition {
  column: string;
  operator: RowFilterOperator;
  value?: string | undefined;
}
