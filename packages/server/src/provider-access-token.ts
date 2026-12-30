import { TRPCError } from '@trpc/server';
import { getAuth } from './get-auth';

/**
 * Resolve a fresh OAuth access token for a linked provider account.
 * Better Auth stores the tokens from sign-in/link and refreshes them
 * (Google/GitHub refresh tokens) when they have expired.
 */
export async function providerAccessToken(headers: Headers, providerId: string): Promise<string> {
  const accounts = await getAuth().api.listUserAccounts({ headers });
  const account = accounts.find((entry) => entry.providerId === providerId);
  if (!account) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: `${providerId} is not linked to your account`,
    });
  }
  const token = await getAuth().api.getAccessToken({
    body: { accountId: account.id },
    headers,
  });
  if (!token.accessToken) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: `No ${providerId} access token available; re-link the account`,
    });
  }
  return token.accessToken;
}
