export function requireOwnerNode(ownerId: string, nodeId: string): void {
  if (!ownerId.trim()) throw new Error('node-trash: ownerId must not be empty');
  if (!nodeId.trim()) throw new Error('node-trash: nodeId must not be empty');
}
