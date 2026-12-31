import { activeEndpointState } from './active-endpoint-state';

/**
 * Cache/mirror namespace for one server+account pair. The same
 * userId on two servers is two different accounts, so both parts
 * scope every cache key and localStorage mirror.
 */
export function serverCacheNamespace(userId: string | null): string {
  return `${activeEndpointState.active?.id ?? 'same-origin'}:${userId ?? 'anonymous'}`;
}
