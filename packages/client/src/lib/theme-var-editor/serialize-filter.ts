import type { FilterValue } from './types';

/** Serialise a single-function filter value. */
export function serializeFilter(filter: FilterValue): string {
  return `${filter.fn}(${filter.amount}${filter.unit})`;
}
