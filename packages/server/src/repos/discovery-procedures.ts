import { githubApiBaseUrl } from '@dockflow/plugin-forge/functions/github-enterprise';
import { Octokit } from 'octokit';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { clonedFullNames } from './cloned-full-names';
import { resolveGithubConnection } from './resolve-github-connection';
import { runGithubOperation } from './run-github-operation';
import { type GithubRepoSummary, summariseGithubRepo } from './summarise-github-repo';

export const discoveryProcedures = {
  /**
   * ALL of the user's GitHub repos: every page, every affiliation.
   * Not connected is a normal state, not an error (salvaged from
   * PR #883): connected=false with an empty list, so opening the
   * repo selector never throws a 412 for a user who has not
   * connected GitHub.
   */
  mine: protectedProcedure.query(async ({ ctx }) => {
    const connection = await resolveGithubConnection(ctx.headers, ctx.session.user.id);
    if (!connection) return { repos: [] as GithubRepoSummary[], total: 0, connected: false };
    const octokit = new Octokit({
      auth: connection.token,
      baseUrl: githubApiBaseUrl(connection.hostname),
    });
    const repos = await runGithubOperation(() =>
      octokit.paginate(octokit.rest.repos.listForAuthenticatedUser, {
        per_page: 100,
        sort: 'updated',
        affiliation: 'owner,collaborator,organization_member',
      }),
    );
    const cloned = await clonedFullNames(ctx.session.user.id);
    return {
      repos: repos.map((repo) => summariseGithubRepo(repo, cloned)),
      total: repos.length,
      connected: true,
    };
  }),

  /** Public GitHub search across all of GitHub. */
  search: protectedProcedure
    .input(z.object({ query: z.string().trim().min(1).max(200) }))
    .query(async ({ ctx, input }) => {
      const connection = await resolveGithubConnection(ctx.headers, ctx.session.user.id);
      const octokit = new Octokit(
        connection
          ? { auth: connection.token, baseUrl: githubApiBaseUrl(connection.hostname) }
          : {},
      );
      const { data } = await runGithubOperation(() =>
        octokit.rest.search.repos({
          q: input.query,
          per_page: 30,
          sort: 'stars',
          order: 'desc',
        }),
      );
      const cloned = await clonedFullNames(ctx.session.user.id);
      return {
        repos: data.items.map((repo) => summariseGithubRepo(repo, cloned)),
        total: data.total_count,
      };
    }),
};
