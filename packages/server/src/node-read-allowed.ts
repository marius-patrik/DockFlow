import type { NodeAccess } from './node-permissions';

export function nodeReadAllowed(access: NodeAccess): boolean {
  return access.role !== null && !access.trashed;
}
