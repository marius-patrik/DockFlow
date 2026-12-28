import { TRPCError } from '@trpc/server';
import { Octokit } from 'octokit';
import { githubApiBaseUrl } from '../../lib/github-enterprise';
import { getStoredGitHubConnection } from '../github-auth';
import { providerAccessToken } from '../procedure';

/**
 * GitHub client procedures (contract: docs/plans/github-client.md).
 * Octokit for the signed-in user: Better Auth OAuth provider token when
 * GitHub is linked that way, else the encrypted token stored by the
 * GitHub CLI device flow (src/server/github-auth.ts), which needs no
 * OAuth app. All GitHub traffic is server-side; the client renders.
 */
export async function githubClient(headers: Headers, userId: string): Promise<Octokit> {
  let accessToken: string;
  let hostname = 'github.com';
  try {
    accessToken = await providerAccessToken(headers, 'github');
  } catch (error) {
    const stored = await getStoredGitHubConnection(userId);
    if (!stored) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message:
          'GitHub is not connected. Use Connect GitHub (device code) or link GitHub from the account menu.',
        cause: error,
      });
    }
    accessToken = stored.token;
    hostname = stored.hostname;
  }
  return new Octokit({ auth: accessToken, baseUrl: githubApiBaseUrl(hostname) });
}
