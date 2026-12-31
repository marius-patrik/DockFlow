import { TRPCError } from '@trpc/server';
import { getStoredGitHubConnection } from '../github-auth';
import { providerAccessToken } from '../provider-access-token';

export async function resolveWikiToken(
  headers: Headers,
  userId: string,
): Promise<{ token: string; hostname: string }> {
  try {
    return { token: await providerAccessToken(headers, 'github'), hostname: 'github.com' };
  } catch {
    const stored = await getStoredGitHubConnection(userId);
    if (!stored) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'GitHub is not connected. Use Connect GitHub (device code) first.',
      });
    }
    return stored;
  }
}
