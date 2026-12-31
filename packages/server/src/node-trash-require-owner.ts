export function requireOwner(ownerId: string): void {
  if (!ownerId.trim()) throw new Error('node-trash: ownerId must not be empty');
}
