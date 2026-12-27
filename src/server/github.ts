import { TRPCError } from '@trpc/server';
import { Octokit } from 'octokit';
import { z } from 'zod';
import { protectedProcedure, providerAccessToken } from './procedure';

async function githubClient(headers: Headers): Promise<Octokit> {
  const accessToken = await providerAccessToken(headers, 'github');
  return new Octokit({ auth: accessToken });
}

async function runGithub<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    const status = (error as { status?: number })?.status;
    const message = error instanceof Error ? error.message : 'GitHub API request failed';
    throw new TRPCError({
      code: status === 404 ? 'NOT_FOUND' : 'BAD_GATEWAY',
      message: status ? `GitHub API ${status}: ${message}` : message,
    });
  }
}

const ownerRepoInput = z.object({
  owner: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub owner'),
  repo: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9_.-]+$/, 'Invalid GitHub repository')
    .refine((value) => value !== '.' && value !== '..', 'Invalid GitHub repository'),
});

/** GitHub procedures, spread into the integrations router. */
export const githubProcedures = {
  githubViewer: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers);
    const { data } = await runGithub(() => octokit.rest.users.getAuthenticated());
    return {
      login: data.login,
      name: data.name,
      avatarUrl: data.avatar_url,
      url: data.html_url,
    };
  }),

  githubRepos: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers);
    const { data } = await runGithub(() =>
      octokit.rest.repos.listForAuthenticatedUser({ per_page: 10, sort: 'updated' }),
    );
    return data.map((repo) => ({
      id: repo.id,
      fullName: repo.full_name,
      private: repo.private,
      url: repo.html_url,
      updatedAt: repo.updated_at,
    }));
  }),

  githubIssues: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers);
    const { data } = await runGithub(() =>
      octokit.rest.issues.listForRepo({
        owner: input.owner,
        repo: input.repo,
        state: 'all',
        sort: 'updated',
        direction: 'desc',
        per_page: 50,
      }),
    );
    return data
      .filter((issue) => !issue.pull_request)
      .map((issue) => ({
        id: issue.id,
        number: issue.number,
        title: issue.title,
        state: issue.state,
        url: issue.html_url,
        author: issue.user?.login ?? 'unknown',
        updatedAt: issue.updated_at,
      }));
  }),

  githubPullRequests: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers);
    const { data } = await runGithub(() =>
      octokit.rest.pulls.list({
        owner: input.owner,
        repo: input.repo,
        state: 'all',
        sort: 'updated',
        direction: 'desc',
        per_page: 50,
      }),
    );
    return data.map((pull) => ({
      id: pull.id,
      number: pull.number,
      title: pull.title,
      state: pull.state,
      url: pull.html_url,
      author: pull.user?.login ?? 'unknown',
      draft: pull.draft ?? false,
      updatedAt: pull.updated_at,
    }));
  }),
};
