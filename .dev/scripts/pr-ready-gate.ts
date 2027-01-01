/**
 * Ready means ready to merge (Patrik, 2026-12-31): the contract is
 * complete AND CI is green on the exact head. Anything else is a
 * draft. Canonical definition: .agents/skills/branch-and-stack.md.
 * This is the mechanical check over `gh pr view --json
 * isDraft,mergeable,mergeStateStatus,statusCheckRollup,body` output;
 * the up-to-date workflow runs the body-checkbox half at the
 * ready_for_review transition, required checks enforce CI green,
 * and audits run this over every open PR.
 */
export interface PrReadyInput {
  isDraft: boolean;
  mergeable: string;
  mergeStateStatus: string;
  statusCheckRollup:
    | {
        status: string;
        conclusion: string | null;
        name?: string;
        workflowName?: string;
        startedAt?: string;
      }[]
    | null;
  body: string | null;
}

/** Reasons this PR is not ready to merge; empty means truly ready. */
export function prReadyRefusals(pr: PrReadyInput): string[] {
  const reasons: string[] = [];
  if (pr.isDraft) reasons.push('draft');
  if (pr.mergeable !== 'MERGEABLE') reasons.push(`not mergeable (${pr.mergeable})`);
  if (pr.mergeStateStatus === 'BEHIND') reasons.push('behind base');
  if (pr.mergeStateStatus === 'DIRTY') reasons.push('conflicting with base');
  // Rollup carries superseded runs; only the latest run per check counts.
  const latest = new Map<string, NonNullable<PrReadyInput['statusCheckRollup']>[number]>();
  for (const check of pr.statusCheckRollup ?? []) {
    const key = `${check.workflowName ?? ''}/${check.name ?? ''}`;
    const prev = latest.get(key);
    if (!prev || (check.startedAt ?? '') >= (prev.startedAt ?? '')) latest.set(key, check);
  }
  const checks = [...latest.values()];
  if (checks.length === 0) reasons.push('no CI checks reported');
  for (const check of checks) {
    if (check.status !== 'COMPLETED') {
      reasons.push(`CI pending: ${check.name ?? 'check'}`);
    } else if (check.conclusion !== 'SUCCESS' && check.conclusion !== 'SKIPPED') {
      reasons.push(`CI ${check.conclusion ?? 'failed'}: ${check.name ?? 'check'}`);
    }
  }
  const body = pr.body ?? '';
  if (!/^- \[x\] Contract complete/im.test(body)) {
    reasons.push('contract-complete checkbox unchecked');
  }
  if (!/^- \[x\] Code review complete/im.test(body)) {
    reasons.push('code-review checkbox unchecked');
  }
  return reasons;
}

export function isReadyToMerge(pr: PrReadyInput): boolean {
  return prReadyRefusals(pr).length === 0;
}
