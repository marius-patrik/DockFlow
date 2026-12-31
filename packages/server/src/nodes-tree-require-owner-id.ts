export function requireOwnerId(ownerId: string): string {
  const owner = ownerId.trim();
  if (!owner) throw new Error('nodes-tree: ownerId must not be empty');
  return owner;
}
