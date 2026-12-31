import { principalMatches } from './principal-matches';
import type { EditableRange } from './restrict-editing';

export function rangeAppliesTo(
  range: EditableRange,
  author: string | undefined,
  groups: readonly string[] = [],
): boolean {
  return (
    range.principals.length === 0 ||
    range.principals.some((principal) => principalMatches(principal, author, groups))
  );
}
