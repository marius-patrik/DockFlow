import type { StackPr } from './pr-stack';

/**
 * Retarget plan after branches merge: every open PR based on a merged
 * branch moves to that branch's own base (its parent in the stack, or
 * trunk) — the next layer becomes landable without waiting for branch
 * deletion. Merged branches absent from `prs` (already closed) retarget
 * straight to trunk.
 */
export function retargetPlan(
  prs: StackPr[],
  mergedHeads: ReadonlySet<string>,
  trunk = 'dev',
): { number: number; headRefName: string; from: string; to: string }[] {
  const byHead = new Map(prs.map((pr) => [pr.headRefName, pr]));
  return prs
    .filter((pr) => mergedHeads.has(pr.baseRefName))
    .map((pr) => ({
      number: pr.number,
      headRefName: pr.headRefName,
      from: pr.baseRefName,
      to: byHead.get(pr.baseRefName)?.baseRefName ?? trunk,
    }))
    .sort((a, b) => a.number - b.number);
}
