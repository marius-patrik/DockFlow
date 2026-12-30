import { githubApiBaseUrl } from '@dockflow/client/lib/github-enterprise';
import { resolveGithubConnectionHostname } from '@dockflow/client/lib/resolve-github-connection-hostname';
import { githubApiBaseUrl } from '@dockflow/plugin-forge/functions/github-enterprise';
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
/**
 * The one connection resolution: provider token (github.com) first,
 * else the stored device-flow/PAT connection with its host. Callers
 * that also need the host (the sessions/security-log handoff) take
 * it from here so the host they report is the host of the client
 * that was actually resolved, never a second lookup that could race
 * a link/unlink and flip to the other host.
 */
export async function githubConnection(
  headers: Headers,
  userId: string,
): Promise<{ octokit: Octokit; hostname: string }> {
  let providerToken: string | null = null;
  let providerError: unknown;
  try {
    providerToken = await providerAccessToken(headers, 'github');
  } catch (error) {
    providerError = error;
  }
  const stored = providerToken === null ? await getStoredGitHubConnection(userId) : null;
  const hostname = resolveGithubConnectionHostname({
    providerConnected: providerToken !== null,
    storedHostname: stored?.hostname,
  });
  const accessToken = providerToken ?? stored?.token;
  if (!hostname || !accessToken) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message:
        'GitHub is not connected. Use Connect GitHub (device code) or link GitHub from the account menu.',
      cause: providerError,
    });
  }
  return {
    hostname,
    octokit: new Octokit({ auth: accessToken, baseUrl: githubApiBaseUrl(hostname) }),
  };
}

export async function githubClient(headers: Headers, userId: string): Promise<Octokit> {
  return (await githubConnection(headers, userId)).octokit;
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
