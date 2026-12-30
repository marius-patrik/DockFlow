import { getStoredGitHubConnection } from '../github-auth';
import { providerAccessToken } from '../provider-access-token';

/** Provider token first, then the stored device-flow connection. */
export async function resolveGithubConnection(
  headers: Headers,
  userId: string,
): Promise<{ token: string; hostname: string } | null> {
  try {
    return { token: await providerAccessToken(headers, 'github'), hostname: 'github.com' };
  } catch {
    return getStoredGitHubConnection(userId);
  }
}
