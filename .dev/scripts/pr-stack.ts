/**
 * Native GitHub PR stacks (2026-12-28): dependent work is a
 * chain of PRs where each PR's base is its parent branch, not dev —
 * stacks on stacks, branches off stack branches, several independent
 * streams landing bottom-up. GitHub renders the stack, scopes each
 * PR's diff/CI to its own slice, and retargets children when a base
 * branch is deleted; this module is the mechanism every other tool
 * (dispatch, land-all, branch-hygiene admission) reads the graph
 * through, so the stack shape lives in exactly one place.
 *
 *   bun .dev/scripts/pr-stack.ts                  # print the stack graph
 *   bun .dev/scripts/pr-stack.ts --check          # cycles/orphans, exit 1 if any
 *   bun .dev/scripts/pr-stack.ts --retarget agent/foo [--apply]
 *       # children of a merged branch get its base (usually dev);
 *       # dry-run unless --apply. GitHub does this itself only when
 *       # the merged branch is deleted — explicit retarget makes
 *       # the next stack layer landable immediately.
 *
 * Landing order is bottom-up: only roots (base = trunk) are
 * landable; a child becomes a root when its parent merges and it is
 * retargeted. Never land a child straight into dev over its open
 * parent — that collapses the stack into one unreviewed mega-diff.
 */
export interface StackPr {
  number: number;
  headRefName: string;
  baseRefName: string;
  isDraft?: boolean;
}

export interface StackGraph {
  trunk: string;
  /** PRs whose base is the trunk: the landable bottom of each stack. */
  roots: StackPr[];
  /** head branch -> PRs stacked directly on it. */
  children: Map<string, StackPr[]>;
  /** head branch -> its PR. */
  byHead: Map<string, StackPr>;
  /** head branch -> stack depth (root = 0). */
  depth: Map<string, number>;
  /** Every PR bottom-up: parents always before their children. */
  order: StackPr[];
  /** Base is neither trunk nor an open PR head (parent merged/closed). */
  orphans: StackPr[];
  /** Head-branch cycles (a based on b based on a): never landable. */
  cycles: string[][];
}

export function buildStackGraph(prs: StackPr[], trunk = 'dev'): StackGraph {
  const byHead = new Map(prs.map((pr) => [pr.headRefName, pr]));
  const children = new Map<string, StackPr[]>();
  const roots: StackPr[] = [];
  const orphans: StackPr[] = [];
  for (const pr of prs) {
    if (pr.baseRefName === trunk) roots.push(pr);
    else if (byHead.has(pr.baseRefName)) {
      children.set(pr.baseRefName, [...(children.get(pr.baseRefName) ?? []), pr]);
    } else orphans.push(pr);
  }
  const byNumber = (a: StackPr, b: StackPr) => a.number - b.number;
  roots.sort(byNumber);
  orphans.sort(byNumber);
  for (const kids of children.values()) kids.sort(byNumber);

  // Bottom-up order + depth by walking roots, then orphans (their
  // parent is gone; they land after retargeting to trunk). Anything
  // unreached sits on a cycle.
  const depth = new Map<string, number>();
  const order: StackPr[] = [];
  const walk = (pr: StackPr, d: number) => {
    if (depth.has(pr.headRefName)) return;
    depth.set(pr.headRefName, d);
    order.push(pr);
    for (const kid of children.get(pr.headRefName) ?? []) walk(kid, d + 1);
  };
  for (const root of roots) walk(root, 0);
  for (const orphan of orphans) walk(orphan, 0);
  const cycles: string[][] = [];
  for (const pr of prs) {
    if (depth.has(pr.headRefName)) continue;
    const cycle: string[] = [];
    let cur: StackPr | undefined = pr;
    while (cur && !depth.has(cur.headRefName) && !cycle.includes(cur.headRefName)) {
      cycle.push(cur.headRefName);
      depth.set(cur.headRefName, cycle.length);
      cur = byHead.get(cur.baseRefName);
    }
    if (cycle.length) cycles.push(cycle);
  }
  return { trunk, roots, children, byHead, depth, order, orphans, cycles };
}

/** The open parent a PR waits on, or null when it is a landable root. */
export function blockedBy(graph: StackGraph, headRefName: string): StackPr | null {
  const pr = graph.byHead.get(headRefName);
  if (!pr || pr.baseRefName === graph.trunk) return null;
  return graph.byHead.get(pr.baseRefName) ?? null;
}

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

/**
 * Admission for auto-merge arming: the bottom PR of every stack (each
 * independent stream gets its own armed root) — children are never
 * armed, auto-merge would merge them into their parent branch instead
 * of waiting for the stack to drain bottom-up into trunk.
 */
export function stackRootsToArm<T extends StackPr>(prs: T[], trunk = 'dev'): T[] {
  const graph = buildStackGraph(prs, trunk);
  return graph.roots.filter((pr) => graph.children.has(pr.headRefName)) as T[];
}

/** Indented stack tree, one stream per root, children under parents. */
export function renderStackGraph(graph: StackGraph): string {
  const lines: string[] = [];
  const render = (pr: StackPr, indent: string) => {
    lines.push(
      `${indent}#${pr.number} ${pr.headRefName} -> ${pr.baseRefName}${pr.isDraft ? ' (draft)' : ''}`,
    );
    for (const kid of graph.children.get(pr.headRefName) ?? []) render(kid, `${indent}  `);
  };
  for (const root of graph.roots) render(root, '');
  for (const orphan of graph.orphans) {
    lines.push(
      `#${orphan.number} ${orphan.headRefName} -> ${orphan.baseRefName} (orphan: retarget to ${graph.trunk})`,
    );
    for (const kid of graph.children.get(orphan.headRefName) ?? []) render(kid, '  ');
  }
  for (const cycle of graph.cycles) lines.push(`cycle: ${cycle.join(' -> ')}`);
  const stacked = graph.order.filter((pr) => (graph.depth.get(pr.headRefName) ?? 0) > 0).length;
  lines.push(
    `stacks: ${graph.roots.length} root(s), ${stacked} stacked PR(s), ` +
      `${graph.orphans.length} orphan(s), ${graph.cycles.length} cycle(s)`,
  );
  return lines.join('\n');
}

// ---------- CLI ----------

const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';

async function openPrs(): Promise<StackPr[]> {
  const proc = Bun.spawn(
    [
      'gh',
      'pr',
      'list',
      '--repo',
      repoSlug,
      '--limit',
      '200',
      '--json',
      'number,headRefName,baseRefName,isDraft',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const out = await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0) throw new Error(`gh pr list failed: ${out.slice(0, 300)}`);
  return JSON.parse(out) as StackPr[];
}

async function main() {
  const args = process.argv.slice(2);
  const prs = await openPrs();
  const graph = buildStackGraph(prs);
  const retargetAt = args.indexOf('--retarget');
  if (retargetAt >= 0) {
    const merged = new Set(args.slice(retargetAt + 1).filter((a) => !a.startsWith('-')));
    const plan = retargetPlan(prs, merged);
    for (const step of plan)
      console.log(`retarget #${step.number} ${step.headRefName}: ${step.from} -> ${step.to}`);
    if (!plan.length) console.log('retarget: nothing based on those branches');
    if (args.includes('--apply')) {
      for (const step of plan) {
        const proc = Bun.spawn(
          ['gh', 'pr', 'edit', String(step.number), '--repo', repoSlug, '--base', step.to],
          { stdout: 'pipe', stderr: 'pipe' },
        );
        const out = await new Response(proc.stderr).text();
        if ((await proc.exited) !== 0)
          throw new Error(`retarget #${step.number} failed: ${out.slice(0, 300)}`);
      }
      console.log(`retarget: applied ${plan.length}`);
    }
    return;
  }
  console.log(renderStackGraph(graph));
  if (args.includes('--check') && (graph.cycles.length || graph.orphans.length)) process.exit(1);
}

if (import.meta.main) await main();
