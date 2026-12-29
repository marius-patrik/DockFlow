import { githubApiBaseUrl } from '@dockflow/client/lib/github-enterprise';
import { TRPCError } from '@trpc/server';
import { Octokit } from 'octokit';
import { getStoredGitHubConnection } from '../github-auth';
import { providerAccessToken } from '../procedure';

/**
 * GitHub client (contract: .agents/notes/plans/github-client.md). Octokit for
 * the signed-in user: Better Auth OAuth provider token when GitHub is
 * linked that way, else the encrypted token stored by the GitHub CLI
 * device flow (packages/server/src/github-auth.ts), which needs no OAuth app.
 * All GitHub traffic is server-side; the client renders.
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

/**
 * Ambient/background GitHub reads (Source Control branch card, badge
 * polls): GitHub not connected is a normal state, so callers answer a
 * typed `unavailable` result instead of a 412 the browser logs on
 * every mount/poll. User-initiated GitHub actions keep using
 * `githubClient` and surface the precondition as an error.
 */
export async function tryGithubClient(
  headers: Headers,
  userId: string,
): Promise<{ octokit: Octokit; unavailable: null } | { octokit: null; unavailable: string }> {
  try {
    return { octokit: await githubClient(headers, userId), unavailable: null };
  } catch (error) {
    if (error instanceof TRPCError && error.code === 'PRECONDITION_FAILED') {
      return { octokit: null, unavailable: error.message };
    }
    throw error;
  }
}
