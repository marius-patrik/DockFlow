import { buildStackGraph } from './build-stack-graph';
import type { StackPr } from './pr-stack';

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
