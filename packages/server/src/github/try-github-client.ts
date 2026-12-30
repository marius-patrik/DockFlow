import { TRPCError } from '@trpc/server';
import type { Octokit } from 'octokit';
import { githubClient } from './github-client';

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
