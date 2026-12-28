/**
 * Pure branch classification for branch-hygiene.ts.
 * A branch is deletable only when every commit survives elsewhere:
 * head of a merged PR (any base — stack children merge into their
 * parent branch, not dev), merged into dev/main, contained in a
 * descendant tip, or a duplicate tip of a kept branch. Protected,
 * open-PR head/base, dirty-worktree and current branches are never
 * deletable. A merely-merged branch waits the age gate: a fresh
 * agent branch at the dev tip is an ancestor of dev with no commits
 * of its own, and deleting it only makes local sync resurrect it.
 */
import { type ClientFreeze, freezeAllowsPr, isBatchBranch, NO_FREEZE } from './client-freeze';
import { stackRootsToArm } from './pr-stack';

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

/**
 * Branches sync must never push/create/fast-forward: everything
 * classified deletable. Syncing first resurrected merged local-only
 * branches on GitHub (delete-branch-on-merge had already removed
 * them) only to delete them again in the same run — and if the
 * delete half failed, the merged branch stayed back on GitHub.
 */
export function syncExclusions(result: Classification): Set<string> {
  return new Set([...result.deletableMerged, ...result.deletableAncestor]);
}

/** land-all batch PRs: arming them is land-all's own safety net. */
export const isBatchPr = (headRefName: string | undefined): boolean => isBatchBranch(headRefName);

export interface AutoMergePr {
  number: number;
  headRefName?: string;
  baseRefName: string;
  isDraft: boolean;
  labels: { name: string }[];
  autoMergeRequest: unknown;
  mergeStateStatus?: string | undefined;
  title?: string;
  /** Fork/outside PR: never auto-merge; Patrik approves any outside PR (2026-12-29). */
  isExternal?: boolean;
}

/**
 * How landable a regular PR is right now, from mergeStateStatus.
 * CLEAN/HAS_HOOKS can merge the moment armed; UNSTABLE/BLOCKED are
 * up to date and merge when pending required checks pass; UNKNOWN
 * is GitHub still computing. BEHIND/DIRTY can never merge under
 * strict protection until the branch is updated (new head, new CI),
 * so arming them only churns — they are never the keeper.
 */
export function mergeableTier(mergeStateStatus: string | undefined): number {
  switch (mergeStateStatus) {
    case 'CLEAN':
    case 'HAS_HOOKS':
      return 0;
    case 'UNSTABLE':
    case 'BLOCKED':
      return 1;
    case 'UNKNOWN':
    case undefined:
      return 2;
    default: // BEHIND, DIRTY, DRAFT, anything new: not landable as-is
      return 3;
  }
}

/**
 * Auto-merge plan (landing efficiency, 2026-12-28: 87 armed PRs
 * under strict protection — only the PR containing the dev tip can
 * ever merge, the rest just churn merge attempts and queue noise).
 * Keep armed: every eligible land-all batch PR (batch landing is
 * the mechanism that drains the pile, and an armed batch PR still
 * lands if the land-all process dies), the bottom PR of every PR
 * stack (each independent stream drains bottom-up; children are
 * never armed — auto-merge would merge them into their parent
 * branch), plus ONE regular PR — the oldest landable one
 * (mergeableTier, then lowest number), not merely the oldest,
 * which is usually BEHIND/DIRTY and unlandable.
 * Every other armed regular PR into dev is DISARMED, so the pile
 * armed before the cap existed drains instead of staying armed
 * forever. Hygiene runs every 30 min and on dev push, so the
 * single slot refills as PRs land; everything else lands via
 * land-all batches. PRs into other bases are never touched.
 */
export function planAutoMerge(input: { prs: AutoMergePr[]; freeze?: ClientFreeze }): {
  arm: number[];
  disarm: number[];
} {
  const freeze = input.freeze ?? NO_FREEZE;
  // Client-working freeze: only batch + fix/process/client PRs
  // are eligible; feature/held PRs are never armed and are
  // disarmed below if anything re-armed them.
  const eligible = (pr: AutoMergePr) =>
    pr.baseRefName === 'dev' &&
    !pr.isExternal &&
    !pr.isDraft &&
    freezeAllowsPr(pr, freeze) &&
    !pr.labels.some((l) => l.name === 'hold' || l.name === 'no-auto-merge');
  const keeper = input.prs
    .filter((pr) => eligible(pr) && !isBatchPr(pr.headRefName))
    .filter((pr) => mergeableTier(pr.mergeStateStatus) < 3)
    .sort(
      (a, b) =>
        mergeableTier(a.mergeStateStatus) - mergeableTier(b.mergeStateStatus) ||
        a.number - b.number,
    )[0];
  const stackRoots = new Set(
    stackRootsToArm(
      input.prs.filter(
        (pr): pr is AutoMergePr & { headRefName: string } => pr.headRefName !== undefined,
      ),
    ).map((pr) => pr.number),
  );
  const keepArmed = (pr: AutoMergePr) =>
    (isBatchPr(pr.headRefName) && eligible(pr)) ||
    pr.number === keeper?.number ||
    (stackRoots.has(pr.number) && eligible(pr) && mergeableTier(pr.mergeStateStatus) < 3);
  const arm = input.prs
    .filter((pr) => eligible(pr) && !pr.autoMergeRequest)
    .filter((pr) => keepArmed(pr))
    .map((pr) => pr.number)
    .sort((a, b) => a - b);
  const disarm = input.prs
    .filter((pr) => pr.baseRefName === 'dev' && pr.autoMergeRequest)
    .filter((pr) => !keepArmed(pr))
    .map((pr) => pr.number)
    .sort((a, b) => a - b);
  return { arm, disarm };
}

/** Ready PRs hygiene should arm auto-merge on (see planAutoMerge). */
export function selectAutoMerge(input: { prs: AutoMergePr[]; freeze?: ClientFreeze }): number[] {
  return planAutoMerge(input).arm;
}

/**
 * Admission (Patrik 2026-12-28 16:57: waiting for the pile to drain
 * does not get it done faster): production starts while batches
 * land. The pile (unlanded tips + dirty) is informational, never a
 * blocker; admission is capped only by machine load headroom and
 * CI queue depth. Integration tasks always dispatch. Every new
 * slice is auto-assigned to the next land batch (land-all picks up
 * unmerged tips), so production never waits for a drain.
 */
export function admissionDecision(input: {
  slug: string;
  loadOk: boolean;
  loadReasons?: string[];
  /** Queued CI runs; null = unknown (API unavailable, fail open). */
  ciQueued: number | null;
  ciQueueLimit: number;
  tips: number;
  dirty: number;
}): { allowed: boolean; wip: number; batch: string; reason: string } {
  const wip = input.tips + input.dirty;
  const batch = 'next-land-batch';
  if (/land|cleanup|hygiene|merge|sync/.test(input.slug)) {
    return { allowed: true, wip, batch, reason: 'integration task' };
  }
  if (!input.loadOk) {
    return {
      allowed: false,
      wip,
      batch,
      reason: `load headroom: ${(input.loadReasons ?? []).join('; ') || 'overloaded'}`,
    };
  }
  if (input.ciQueued !== null && input.ciQueued >= input.ciQueueLimit) {
    return {
      allowed: false,
      wip,
      batch,
      reason: `CI queue ${input.ciQueued} >= limit ${input.ciQueueLimit}`,
    };
  }
  return {
    allowed: true,
    wip,
    batch,
    reason: `admitted parallel to landing (pile ${wip} informational, batch ${batch})`,
  };
}

/**
 * Refill: hygiene/cron checks call this when a slot frees; refill
 * immediately up to free slots and queued tasks while load/CI have
 * headroom. Pile size never reduces refill.
 */
export function refillDecision(input: {
  freeSlots: number;
  queuedTasks: number;
  loadOk: boolean;
  ciQueued: number | null;
  ciQueueLimit: number;
}): { refill: number; reason: string } {
  if (!input.loadOk) return { refill: 0, reason: 'load headroom' };
  if (input.ciQueued !== null && input.ciQueued >= input.ciQueueLimit) {
    return { refill: 0, reason: `CI queue ${input.ciQueued} >= limit ${input.ciQueueLimit}` };
  }
  const refill = Math.max(0, Math.min(input.freeSlots, input.queuedTasks));
  return { refill, reason: refill > 0 ? 'refill now, parallel to landing' : 'no free slot/task' };
}

/** Back-compat report shape: pile is informational, never blocks. */
export function wipDecision(input: { tips: number; dirty: number; limit: number; slug: string }): {
  allowed: boolean;
  wip: number;
  reason: string;
} {
  const wip = input.tips + input.dirty;
  return { allowed: true, wip, reason: `pile ${wip} informational (admission by load/CI)` };
}

export interface BatchStack {
  branch: string;
  /** Constituent head sha recorded by land-all at batch build. */
  sha?: string | undefined;
}

/** Parse the `Stacks:` list land-all writes into a batch PR body. */
export function parseBatchStacks(body: string): BatchStack[] {
  const out: BatchStack[] = [];
  for (const line of body.split('\n')) {
    const m = line.match(/^-\s+(\S+)(?:\s+@\s+([0-9a-f]{7,40}))?\s*$/);
    if (m?.[1]) out.push({ branch: m[1], sha: m[2] });
  }
  return out;
}

export interface SupersededPr {
  number: number;
  headRefName: string;
  headSha: string;
  labels: { name: string }[];
}

/**
 * Superseded-close plan (Patrik 2026-12-28: "close superseded now
 * no? and it should be automatic"). A constituent PR closes itself
 * once its content is in dev, proven mechanically — never by title
 * or age: its head sha is the exact sha a merged batch recorded,
 * its head is already an ancestor of the base, or every non-merge
 * commit is patch-equivalent in the base (`git cherry` clean) and
 * it was a merged batch's constituent (or a leftover batch branch
 * itself). A constituent that advanced after its batch merged has
 * new work and stays open; `hold`/`no-auto-merge` opts out.
 */
export function planSupersededClose(input: {
  openPrs: SupersededPr[];
  mergedBatches: { number: number; stacks: BatchStack[] }[];
  /** Open PR numbers whose head is an ancestor of the base. */
  ancestorOfBase: Set<number>;
  /** Open PR numbers with no patch-new commit vs the base. */
  patchEquivalent: Set<number>;
  dirty: Set<string>;
}): { number: number; headRefName: string; reason: string }[] {
  const recorded = new Map<string, { batch: number; sha?: string | undefined }>();
  for (const b of input.mergedBatches)
    for (const s of b.stacks) recorded.set(s.branch, { batch: b.number, sha: s.sha });
  const out: { number: number; headRefName: string; reason: string }[] = [];
  for (const pr of input.openPrs) {
    if (pr.labels.some((l) => l.name === 'hold' || l.name === 'no-auto-merge')) continue;
    if (input.dirty.has(pr.headRefName)) continue;
    const rec = recorded.get(pr.headRefName);
    if (rec?.sha && rec.sha === pr.headSha)
      out.push({
        number: pr.number,
        headRefName: pr.headRefName,
        reason: `constituent of merged batch #${rec.batch} at recorded head`,
      });
    else if (input.ancestorOfBase.has(pr.number))
      out.push({
        number: pr.number,
        headRefName: pr.headRefName,
        reason: 'head already merged into base',
      });
    else if (input.patchEquivalent.has(pr.number) && (rec || isBatchPr(pr.headRefName)))
      out.push({
        number: pr.number,
        headRefName: pr.headRefName,
        reason: rec
          ? `constituent of merged batch #${rec.batch}, patch-equivalent in base`
          : 'leftover batch branch, patch-equivalent in base',
      });
  }
  return out.sort((a, b) => a.number - b.number);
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
