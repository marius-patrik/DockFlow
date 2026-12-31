import { UUID_RE } from './nodes-tree';

export function requireNodeId(label: string, nodeId: string): string {
  const id = nodeId.trim();
  if (!UUID_RE.test(id)) throw new Error(`nodes-tree: ${label} must be a uuid, got: ${nodeId}`);
  return id;
}
