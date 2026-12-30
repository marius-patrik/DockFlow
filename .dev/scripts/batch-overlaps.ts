import { OVERLAP_EXEMPT, type TipFiles } from './landing-automation';

/** Pairwise same-batch file overlaps (evidence / tests). */
export function batchOverlaps(groups: TipFiles[][]): number {
  let n = 0;
  for (const group of groups)
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const a = new Set((group[i]?.files ?? []).filter((f) => !OVERLAP_EXEMPT.test(f)));
        if ((group[j]?.files ?? []).some((f) => a.has(f) && !OVERLAP_EXEMPT.test(f))) n++;
      }
  return n;
}
