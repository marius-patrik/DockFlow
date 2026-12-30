import { passkeyClient } from '@better-auth/passkey/client';
import { twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { endpointFetch } from '@/lib/remote-servers/endpoint-fetch';
import { onEndpointTeardown } from '@/lib/remote-servers/on-endpoint-teardown';

/**
 * Auth follows the active remote server: the client's base URL is
 * fixed at construction, so requests are re-pointed at fetch time
 * (path preserved, origin swapped, credentials included). With no
 * server selected this is exactly the same-origin client. On a
 * server switch the cached session is invalidated so `useSession`
 * refetches against the new server instead of showing the old
 * server's account.
 */
export const authClient = createAuthClient({
  baseURL: window.location.origin,
  plugins: [twoFactorClient(), passkeyClient()],
  fetchOptions: { customFetchImpl: endpointFetch },
});

onEndpointTeardown(() => {
  authClient.$store.notify('$sessionSignal');
});

export const {
  useSession,
  signIn,
  signUp,
  signOut,
  linkSocial,
  twoFactor,
  passkey,
  listSessions,
  revokeSession,
  changePassword,
} = authClient;
