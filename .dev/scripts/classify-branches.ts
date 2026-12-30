import {
  type BranchInfo,
  type Classification,
  PROTECTED_BRANCHES,
} from './branch-hygiene-classify';

export function classifyBranches(input: {
  branches: BranchInfo[];
  openPrHeads: Set<string>;
  openPrBases: Set<string>;
  dirty: Set<string>;
  current: string;
  nowUnix: number;
  minAgeMinutes: number;
  /** Heads of merged PRs whose merged oid is still the branch tip. */
  mergedPrHeads?: Set<string>;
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
    if (input.mergedPrHeads?.has(b.name)) {
      // Merged PR head at the merged oid: deletable now, whatever
      // the base was (dev, main, or a stack parent branch).
      if (undeletable(b)) kept.push(b.name);
      else deletableMerged.push(b.name);
      continue;
    }
    if (b.merged) {
      if (undeletable(b) || !oldEnough(b)) kept.push(b.name);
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
