/**
 * Websocket URL for a document room on its owning instance
 * (database.md §22): a local owner keeps the active endpoint URL the
 * caller resolved; a remote owner origin maps https→wss / http→ws
 * with the same path. Malformed owner origins fall back to the
 * active endpoint, where the server names the owner in its refusal.
 */
export function collaborationWsUrl(
  documentId: string,
  route: { isLocal: boolean; ownerUrl: string } | null,
  localWsUrl: string,
): string {
  if (!route || route.isLocal || !route.ownerUrl) return localWsUrl;
  try {
    const owner = new URL(route.ownerUrl);
    const scheme = owner.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${scheme}//${owner.host}/api/document/collaboration/ws?documentId=${encodeURIComponent(documentId)}`;
  } catch {
    return localWsUrl;
  }
}
