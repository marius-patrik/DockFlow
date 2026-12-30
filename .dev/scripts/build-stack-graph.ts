import type { StackGraph, StackPr } from './pr-stack';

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
