import { Octokit } from 'octokit';
import { z } from 'zod';
import { githubApiBaseUrl } from '../../lib/github-enterprise';
import { protectedProcedure } from '../procedure';
import { clonedFullNames } from './cloned-full-names';
import { resolveGithubConnection } from './resolve-github-connection';
import { runGithubOperation } from './run-github-operation';
import { summariseGithubRepo } from './summarise-github-repo';

export const discoveryProcedures = {
  /**
   * ALL of the user's GitHub repos: every page, every affiliation.
   * No GitHub connection is a typed state (`connected: false`), not
   * a thrown precondition: the repo selector queries this on open
   * and renders the connect hint, so a 412 only polluted the console
   * (headless client smoke, 2026-12-29).
   */
  mine: protectedProcedure.query(async ({ ctx }) => {
    const connection = await resolveGithubConnection(ctx.headers, ctx.session.user.id);
    if (!connection) return { repos: [], total: 0, connected: false };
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
