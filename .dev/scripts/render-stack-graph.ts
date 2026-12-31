import type { StackGraph, StackPr } from './pr-stack';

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
