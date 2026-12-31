export function makeSearchChunk(userId: string, workspaceId: string, term: string, nodeId: string) {
  return {
    userId,
    workspaceId,
    nodeId,
    chunkIndex: 0,
    title: `${term} title`,
    body: `body mentioning ${term} exactly once`,
  };
}
