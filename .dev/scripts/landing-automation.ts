/**
 * Lever B landing automation — pure decisions shared by land-all,
 * branch-hygiene, dispatch and merge-queue (2026-12-28:
 * landing/cleanup/sync automatic end-to-end, no manual
 * orchestration). Everything here is deterministic and unit-tested;
 * the scripts own the git/gh side effects.
 */
import { createHash } from 'node:crypto';
import { mergeTodoRows, parseTodoRows, todoFileForRow, todoItemKey } from './todo-table';

// ---------- graph-colour batching by file overlap ----------

export interface TipFiles {
  branch: string;
  size: number;
  files: string[];
}

/**
 * Colour tips so tips sharing a file land in different batches
 * (their union merges never fight inside one batch), balancing
 * batch size secondarily. Greedy DSATUR-lite: most-constrained tip
 * first (highest overlap degree, then size), assign the
 * least-loaded colour with no file conflict; if every colour
 * conflicts, the least-conflicting/lightest colour wins (batch
 * count is a CI-wait budget, not a hard constraint).
 * Shared bookkeeping files (.agents tables, AGENTS.md, baselines)
 * are excluded from overlap: every tip touches them and they have
 * dedicated union resolvers — counting them would make the graph
 * a clique and colouring meaningless.
 */
export const OVERLAP_EXEMPT =
  /^(\.agents\/(TODO|BACKLOG|DECISIONS|AGENTS)\.md|.*-baseline\.(ya?ml|json)|ratchets-baseline\..*)$/;

export function colourBatches(tips: TipFiles[], count: number): TipFiles[][] {
  const colours = Math.max(1, Math.min(count, tips.length || 1));
  const fileSets = new Map(
    tips.map((t) => [t.branch, new Set(t.files.filter((f) => !OVERLAP_EXEMPT.test(f)))]),
  );
  const degree = (t: TipFiles) =>
    tips.filter(
      (o) =>
        o.branch !== t.branch &&
        [...(fileSets.get(t.branch) ?? [])].some((f) => fileSets.get(o.branch)?.has(f)),
    ).length;
  const ordered = [...tips].sort(
    (a, b) => degree(b) - degree(a) || b.size - a.size || a.branch.localeCompare(b.branch),
  );
  const bins: { items: TipFiles[]; total: number; files: Set<string> }[] = Array.from(
    { length: colours },
    () => ({ items: [], total: 0, files: new Set<string>() }),
  );
  for (const tip of ordered) {
    const files = fileSets.get(tip.branch) ?? new Set<string>();
    const scored = bins.map((bin, i) => ({
      i,
      conflicts: [...files].filter((f) => bin.files.has(f)).length,
      total: bin.total,
    }));
    scored.sort((a, b) => a.conflicts - b.conflicts || a.total - b.total || a.i - b.i);
    const bin = bins[scored[0]?.i ?? 0] ?? { items: [], total: 0, files: new Set<string>() };
    bin.items.push(tip);
    bin.total += tip.size;
    for (const f of files) bin.files.add(f);
  }
  return bins.map((b) => b.items).filter((b) => b.length > 0);
}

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

// ---------- mega-batch ----------

/** Pile above this lands as ONE mega-batch (bisect bounds failure). */
export const MEGA_BATCH_THRESHOLD = 24;

export function batchCountDecision(input: {
  tipCount: number;
  requested: number | null;
  serial: boolean;
  megaThreshold?: number;
}): { batches: number; mega: boolean; reason: string } {
  const { tipCount, requested, serial } = input;
  const threshold = input.megaThreshold ?? MEGA_BATCH_THRESHOLD;
  if (serial || requested === 0 || tipCount <= 1)
    return { batches: 0, mega: false, reason: 'serial' };
  if (requested !== null)
    return { batches: Math.min(requested, tipCount), mega: false, reason: 'explicit --batches' };
  if (tipCount > threshold)
    return {
      batches: 1,
      mega: true,
      reason: `pile ${tipCount} > ${threshold}: one mega-batch, split-on-fail bisect bounds it`,
    };
  return {
    batches: Math.min(4, Math.ceil(tipCount / 10), tipCount),
    mega: false,
    reason: 'adaptive ~10 tips/batch, cap 4',
  };
}

/**
 * Deterministic batch branch name from its constituent set: a
 * retry/re-run of the same batch reuses the same branch and PR
 * instead of minting a fresh timestamped branch every attempt.
 */
export function batchBranchName(tips: string[], index: number): string {
  const hash = createHash('sha256')
    .update([...tips].sort().join('\n'))
    .digest('hex')
    .slice(0, 10);
  return `agent/land-batch-${hash}-${index + 1}`;
}

// ---------- GitHub rate-limit backoff (REST preferred by callers) ----------

export interface RateLimitVerdict {
  limited: boolean;
  /** Milliseconds to wait before retrying (0 when not limited). */
  waitMs: number;
  reason: string;
}

/**
 * Classify a gh/API failure as rate-limited and how long to back
 * off. Honours Retry-After / x-ratelimit-reset when present in the
 * output; secondary (abuse) limits get a longer floor. Callers
 * retry the SAME request/branch — never mint new work to retry.
 */
export function classifyRateLimit(
  output: string,
  attempt = 0,
  nowMs = Date.now(),
): RateLimitVerdict {
  const text = output.toLowerCase();
  const limited =
    /rate limit|secondary rate|abuse detection|too many requests|\b429\b/.test(text) ||
    (/403/.test(text) && /limit|abuse/.test(text));
  if (!limited) return { limited: false, waitMs: 0, reason: '' };
  const retryAfter = /retry-after[:\s]+(\d+)/.exec(text);
  if (retryAfter)
    return { limited: true, waitMs: Number(retryAfter[1]) * 1000, reason: 'retry-after' };
  const reset = /x-ratelimit-reset[:\s]+(\d+)/.exec(text);
  if (reset) {
    const waitMs = Math.max(1000, Number(reset[1]) * 1000 - nowMs);
    return { limited: true, waitMs, reason: 'x-ratelimit-reset' };
  }
  const secondary = /secondary|abuse/.test(text);
  const base = secondary ? 60_000 : 5_000;
  return {
    limited: true,
    waitMs: Math.min(15 * 60_000, base * 2 ** attempt),
    reason: secondary ? 'secondary limit backoff' : 'rate-limit backoff',
  };
}

/** Run a gh-shaped command, backing off and retrying in place on rate limits. */
export async function withRateLimitBackoff(
  runOnce: () => Promise<{ code: number; out: string }>,
  opts: {
    maxRetries?: number;
    sleep?: (ms: number) => Promise<void>;
    log?: (msg: string) => void;
  } = {},
): Promise<{ code: number; out: string }> {
  const sleep = opts.sleep ?? ((ms: number) => Bun.sleep(ms));
  let result = await runOnce();
  for (let attempt = 0; result.code !== 0 && attempt < (opts.maxRetries ?? 4); attempt++) {
    const verdict = classifyRateLimit(result.out, attempt);
    if (!verdict.limited) break;
    opts.log?.(
      `github ${verdict.reason}: backing off ${Math.round(verdict.waitMs / 1000)}s (retry ${attempt + 1}, same request)`,
    );
    await sleep(verdict.waitMs);
    result = await runOnce();
  }
  return result;
}

// ---------- constituent PRs: disarm + cancel duplicate CI ----------

export interface ConstituentPr {
  number: number;
  headRefName: string;
  isDraft: boolean;
  autoMergeRequest: unknown;
  labels?: { name: string }[];
}

export interface ConstituentPlan {
  /** PR numbers whose auto-merge must be disarmed (batch supersedes). */
  disarm: number[];
  /** Branches whose queued/in-progress CI runs are duplicate work. */
  cancelCiBranches: string[];
}

/**
 * When tips land via a batch, their own PRs must not also land or
 * burn CI: disarm armed constituent PRs and cancel their runs.
 * Drafts run no CI and cannot auto-merge, so they are left alone;
 * hold/no-auto-merge constituents are never touched.
 */
export function planConstituentActions(prs: ConstituentPr[], tips: string[]): ConstituentPlan {
  const tipSet = new Set(tips);
  const mine = prs.filter(
    (pr) =>
      tipSet.has(pr.headRefName) &&
      !pr.isDraft &&
      !(pr.labels ?? []).some((l) => l.name === 'hold' || l.name === 'no-auto-merge'),
  );
  return {
    disarm: mine
      .filter((pr) => pr.autoMergeRequest)
      .map((pr) => pr.number)
      .sort((a, b) => a - b),
    cancelCiBranches: [...new Set(mine.map((pr) => pr.headRefName))].sort(),
  };
}

/** REST pulls payload -> the PR shape hygiene/land-all consume. */
export function restPrToPr(raw: Record<string, unknown>): {
  number: number;
  headRefName: string;
  headRefOid: string;
  baseRefName: string;
  isDraft: boolean;
  labels: { name: string }[];
  autoMergeRequest: unknown;
  mergeStateStatus?: string | undefined;
  isExternal: boolean;
} {
  const head = raw.head as
    | { ref?: string; sha?: string; repo?: { full_name?: string } | null }
    | undefined;
  const base = raw.base as { ref?: string; repo?: { full_name?: string } | null } | undefined;
  const mergeableState = typeof raw.mergeable_state === 'string' ? raw.mergeable_state : undefined;
  return {
    number: Number(raw.number),
    headRefName: head?.ref ?? '',
    headRefOid: head?.sha ?? '',
    baseRefName: base?.ref ?? '',
    isDraft: raw.draft === true,
    labels: ((raw.labels as { name: string }[] | undefined) ?? []).map((l) => ({ name: l.name })),
    autoMergeRequest: raw.auto_merge ?? null,
    // Outside PR (fork head, or author not owner/member/collaborator):
    // allowed to exist, never auto-merged; the owner approves (2026-12-29).
    isExternal:
      (head?.repo?.full_name !== undefined &&
        base?.repo?.full_name !== undefined &&
        head.repo.full_name !== base.repo.full_name) ||
      (typeof raw.author_association === 'string' &&
        !['OWNER', 'MEMBER', 'COLLABORATOR'].includes(raw.author_association)),
    // REST mergeable_state vocabulary -> mergeStateStatus tiers.
    ...(mergeableState === 'clean' || mergeableState === 'has_hooks'
      ? { mergeStateStatus: 'CLEAN' }
      : mergeableState === 'unstable' || mergeableState === 'blocked'
        ? { mergeStateStatus: 'BLOCKED' }
        : mergeableState === 'behind'
          ? { mergeStateStatus: 'BEHIND' }
          : mergeableState === 'dirty'
            ? { mergeStateStatus: 'DIRTY' }
            : mergeableState === 'draft'
              ? { mergeStateStatus: 'DRAFT' }
              : {}),
  };
}

// ---------- PLAN/TODO row reconcile across the three tables ----------

/**
 * Reconcile TODO/BACKLOG/DECISIONS as one set: duplicate items
 * across files merge into one row, marker rows re-home per the
 * section rule (editor-parity/later to BACKLOG, approval to
 * DECISIONS, everything else TODO whatever its priority),
 * numbers stay globally unique. Returns new text per path (only
 * paths whose content changes need writing). Headers preserved.
 */
export function reconcileTodoFiles(files: Record<string, string>): Record<string, string> {
  const paths = Object.keys(files);
  const origin = new Map<string, string>();
  for (const p of paths)
    for (const row of parseTodoRows(files[p] ?? '')) {
      const key = todoItemKey(row.cells[0] ?? '');
      if (!origin.has(key)) origin.set(key, p);
    }
  const merged = mergeTodoRows(paths.map((p) => files[p] ?? ''));
  const byPath = new Map<string, string[][]>(paths.map((p) => [p, []]));
  for (const cells of merged) {
    const home = todoFileForRow(
      cells,
      origin.get(todoItemKey(cells[0] ?? '')) ?? '.agents/TODO.md',
    );
    (byPath.get(home) ?? byPath.get(paths[0] ?? ''))?.push(cells);
  }
  const out: Record<string, string> = {};
  for (const p of paths) {
    const lines = (files[p] ?? '').split('\n');
    const headerEnd = lines.findIndex((l) => /^\| (?:# \| )?Item \|/.test(l));
    const header = (headerEnd >= 0 ? lines.slice(0, headerEnd) : lines).join('\n').trimEnd();
    const rows = (byPath.get(p) ?? []).map((c) => `| ${c.join(' | ')} |`);
    out[p] = [
      header,
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      ...rows,
      '',
    ].join('\n');
  }
  return out;
}
