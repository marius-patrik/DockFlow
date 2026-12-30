import { factorySuffix } from './factory-suffix';

export function makeSearchChunk(userId: string, workspaceId: string, term: string) {
  return {
    userId,
    workspaceId,
    entityType: 'document',
    entityId: factorySuffix('entity'),
    chunkIndex: 0,
    title: `${term} title`,
    body: `body mentioning ${term} exactly once`,
  };
}
