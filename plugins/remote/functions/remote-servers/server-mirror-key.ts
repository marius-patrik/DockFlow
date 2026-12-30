import { activeEndpointState } from './active-endpoint-state';

/**
 * localStorage mirror key scoped to the active server+account.
 * Same-origin keeps the legacy `base:userId` key so existing mirrors
 * survive; a remote server gets `base:serverId:userId`.
 */
export function serverMirrorKey(baseKey: string, userId: string | null): string {
  return activeEndpointState.active
    ? `${baseKey}:${activeEndpointState.active.id}:${userId ?? 'anonymous'}`
    : `${baseKey}:${userId ?? 'anonymous'}`;
}
