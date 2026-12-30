import { PROTECTED_BRANCHES } from './cleanup-branches';

/** Branches safe to delete: merged, unprotected, no open PR. */
export function selectDeletable(input: {
  merged: string[];
  openPrHeads: Set<string>;
  current: string;
}): string[] {
  return input.merged.filter(
    (b) => b && !PROTECTED_BRANCHES.has(b) && b !== input.current && !input.openPrHeads.has(b),
  );
}
