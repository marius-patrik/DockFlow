import { buildStackGraph } from './build-stack-graph';
import { openPrs } from './pr-stack-open-prs';
import { renderStackGraph } from './render-stack-graph';
import { retargetPlan } from './retarget-plan';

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

export const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';

if (import.meta.main) await main();
