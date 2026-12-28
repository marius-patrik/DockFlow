import { passkeyClient } from '@better-auth/passkey/client';
import { twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  baseURL: window.location.origin,
  plugins: [twoFactorClient(), passkeyClient()],
});

export const { useSession, signIn, signUp, signOut, linkSocial, twoFactor, passkey } = authClient;
