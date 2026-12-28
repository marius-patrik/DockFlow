/**
 * Pure branch classification for branch-hygiene.ts.
 * A branch is deletable only when every commit survives elsewhere:
 * merged into dev/main, contained in a descendant tip, or a duplicate
 * tip of a kept branch. Protected, open-PR head/base, dirty-worktree
 * and current branches are never deletable.
 */
export const PROTECTED_BRANCHES = new Set(['dev', 'main', 'master']);

export interface BranchInfo {
  name: string;
  sha: string;
  committerUnix: number;
  merged: boolean;
  /** Other branch names whose history contains this branch's tip. */
  containedBy: string[];
  diverged?: boolean;
}

export interface Classification {
  deletableMerged: string[];
  deletableAncestor: string[];
  /** Unmerged branch tips with no descendant: need a PR / landing. */
  tips: string[];
  kept: string[];
}

export function classifyBranches(input: {
  branches: BranchInfo[];
  openPrHeads: Set<string>;
  openPrBases: Set<string>;
  dirty: Set<string>;
  current: string;
  nowUnix: number;
  minAgeMinutes: number;
}): Classification {
  const { branches, openPrHeads, openPrBases, dirty, current } = input;
  const byName = new Map(branches.map((b) => [b.name, b]));
  const undeletable = (b: BranchInfo) =>
    PROTECTED_BRANCHES.has(b.name) ||
    b.name === current ||
    openPrHeads.has(b.name) ||
    openPrBases.has(b.name) ||
    dirty.has(b.name) ||
    b.diverged === true;
  const oldEnough = (b: BranchInfo) => input.nowUnix - b.committerUnix >= input.minAgeMinutes * 60;

  // Duplicate tips (same sha): keep one, preferring PR/dirty/protected,
  // then newest, then name for determinism.
  const duplicateLosers = new Set<string>();
  const bySha = new Map<string, BranchInfo[]>();
  for (const b of branches) {
    if (b.merged) continue;
    bySha.set(b.sha, [...(bySha.get(b.sha) ?? []), b]);
  }
  const keeperRank = (b: BranchInfo) =>
    (PROTECTED_BRANCHES.has(b.name) ? 8 : 0) +
    (openPrHeads.has(b.name) ? 4 : 0) +
    (dirty.has(b.name) ? 2 : 0) +
    (b.name === current ? 1 : 0);
  for (const group of bySha.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort(
      (a, b) =>
        keeperRank(b) - keeperRank(a) ||
        b.committerUnix - a.committerUnix ||
        a.name.localeCompare(b.name),
    );
    for (const loser of sorted.slice(1)) duplicateLosers.add(loser.name);
  }

  const deletableMerged: string[] = [];
  const deletableAncestor: string[] = [];
  const tips: string[] = [];
  const kept: string[] = [];

  for (const b of branches) {
    if (b.merged) {
      if (undeletable(b)) kept.push(b.name);
      else deletableMerged.push(b.name);
      continue;
    }
    const strictDescendant = b.containedBy.some((other) => {
      const o = byName.get(other);
      return o !== undefined && other !== b.name && o.sha !== b.sha && !o.merged;
    });
    const isAncestor = strictDescendant || duplicateLosers.has(b.name);
    if (isAncestor && !undeletable(b) && oldEnough(b)) {
      deletableAncestor.push(b.name);
    } else if (isAncestor || undeletable(b)) {
      kept.push(b.name);
    } else {
      tips.push(b.name);
    }
  }
  const sort = (xs: string[]) => xs.sort((a, b) => a.localeCompare(b));
  return {
    deletableMerged: sort(deletableMerged),
    deletableAncestor: sort(deletableAncestor),
    tips: sort(tips),
    kept: sort(kept),
  };
}

/** land-all batch PRs: arming them is land-all's own safety net. */
export const isBatchPr = (headRefName: string | undefined): boolean =>
  (headRefName ?? '').startsWith('agent/land-batch-');

/**
 * Ready PRs hygiene should arm auto-merge on. Landing-efficiency
 * cap (2026-12-28: 87 armed PRs under strict protection — only the
 * PR containing the dev tip can ever merge, the rest just churn
 * merge attempts and queue noise): every eligible land-all batch
 * PR (batch landing is the mechanism that drains the pile, and an
 * armed batch PR still lands if the land-all process dies), plus
 * at most ONE regular PR — the oldest eligible (lowest number).
 * Hygiene runs every 30 min and on dev push, so the single armed
 * slot refills as PRs land; everything else lands via land-all
 * batches, which pre-merge many tips into one PR.
 */
export function selectAutoMerge(input: {
  prs: {
    number: number;
    headRefName?: string;
    baseRefName: string;
    isDraft: boolean;
    labels: { name: string }[];
    autoMergeRequest: unknown;
  }[];
}): number[] {
  const eligible = input.prs.filter(
    (pr) =>
      pr.baseRefName === 'dev' &&
      !pr.isDraft &&
      !pr.autoMergeRequest &&
      !pr.labels.some((l) => l.name === 'hold' || l.name === 'no-auto-merge'),
  );
  const batches = eligible.filter((pr) => isBatchPr(pr.headRefName)).map((pr) => pr.number);
  const oldestRegular = eligible
    .filter((pr) => !isBatchPr(pr.headRefName))
    .sort((a, b) => a.number - b.number)
    .slice(0, 1)
    .map((pr) => pr.number);
  return [...batches, ...oldestRegular].sort((a, b) => a - b);
}

/** WIP limit: new dispatch is refused while unlanded tips pile up. */
export function wipDecision(input: { tips: number; dirty: number; limit: number; slug: string }): {
  allowed: boolean;
  wip: number;
  reason: string;
} {
  const wip = input.tips + input.dirty;
  const integrationTask = /land|cleanup|hygiene|merge|sync/.test(input.slug);
  if (wip < input.limit || integrationTask) {
    return { allowed: true, wip, reason: integrationTask ? 'integration task' : 'under limit' };
  }
  return {
    allowed: false,
    wip,
    reason: `WIP ${wip} >= limit ${input.limit}: land/clean existing tips before dispatching new work`,
  };
}

/** Tips with no commit for `staleHours`: forgotten-work alarm. */
export function staleTips(
  branches: BranchInfo[],
  tips: string[],
  nowUnix: number,
  staleHours = 24,
): string[] {
  const byName = new Map(branches.map((b) => [b.name, b]));
  return tips.filter(
    (name) => nowUnix - (byName.get(name)?.committerUnix ?? nowUnix) > staleHours * 3600,
  );
}
