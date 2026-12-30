import { factorySuffix } from './factory-suffix';

export function makeNode(ownerId: string, workspaceId: string, kind = 'folder') {
  return { ownerId, workspaceId, kind, name: `Node ${factorySuffix('node')}` };
}
