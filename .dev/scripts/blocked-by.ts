import type { StackGraph, StackPr } from './pr-stack';

/** The open parent a PR waits on, or null when it is a landable root. */
export function blockedBy(graph: StackGraph, headRefName: string): StackPr | null {
  const pr = graph.byHead.get(headRefName);
  if (!pr || pr.baseRefName === graph.trunk) return null;
  return graph.byHead.get(pr.baseRefName) ?? null;
}
