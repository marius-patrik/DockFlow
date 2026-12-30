import { activeEndpointState } from './active-endpoint-state';

/**
 * Credentials mode for endpoint fetches: a remote origin needs
 * 'include' for its session cookie; same-origin keeps the default.
 */
export function endpointCredentials(): RequestCredentials {
  return activeEndpointState.active ? 'include' : 'same-origin';
}
