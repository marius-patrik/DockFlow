import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { githubClient } from './github-client';
import { ownerRepoInput, pageInput } from './github-inputs';
import { mapUser } from './github-mappers';
import { runGithub } from './run-github';

export const githubRepoProcedures = {
  githubViewer: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() => octokit.rest.users.getAuthenticated());
    return {
      login: data.login,
      name: data.name,
      avatarUrl: data.avatar_url,
      url: data.html_url,
      bio: data.bio,
      publicRepos: data.public_repos,
      privateRepos: data.total_private_repos ?? 0,
      followers: data.followers,
      following: data.following,
    };
  }),

  /**
   * ALL repositories the user can access (owner + collaborator + org
   * member), paginated to completion. The old per_page:10 single page
   * truncated the list — that was the "not showing all my repos" bug.
   */

  githubRepos: protectedProcedure
    .input(
      z
        .object({
          sort: z.enum(['created', 'updated', 'pushed', 'full_name']).default('pushed'),
          direction: z.enum(['asc', 'desc']).default('desc'),
          visibility: z.enum(['all', 'public', 'private']).default('all'),
          affiliation: z
            .string()
            .max(100)
            .regex(/^[a-z_,]+$/)
            .default('owner,collaborator,organization_member'),
        })
        .optional(),
    )
    .query(async ({ ctx, input: rawInput }) => {
      const input = {
        sort: 'pushed' as const,
        direction: 'desc' as const,
        visibility: 'all' as const,
        affiliation: 'owner,collaborator,organization_member',
        ...rawInput,
      };
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.paginate(octokit.rest.repos.listForAuthenticatedUser, {
          per_page: 100,
          sort: input.sort,
          direction: input.direction,
          visibility: input.visibility,
          affiliation: input.affiliation,
        }),
      );
      const items = data.slice(0, 2000).map((repo) => ({
        id: repo.id,
        name: repo.name,
        fullName: repo.full_name,
        owner: repo.owner.login,
        ownerAvatarUrl: repo.owner.avatar_url,
        private: repo.private,
        fork: repo.fork,
        archived: repo.archived,
        isTemplate: repo.is_template ?? false,
        description: repo.description,
        language: repo.language,
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        watchers: repo.watchers_count,
        openIssues: repo.open_issues_count,
        defaultBranch: repo.default_branch,
        topics: repo.topics ?? [],
        url: repo.html_url,
        cloneUrl: repo.clone_url,
        sshUrl: repo.ssh_url,
        pushedAt: repo.pushed_at,
        updatedAt: repo.updated_at,
        createdAt: repo.created_at,
      }));
      return { items, total: data.length };
    }),

  githubRepo: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data: repo } = await runGithub(() => octokit.rest.repos.get(input));
    let readme: string | null = null;
    try {
      const { data } = await octokit.rest.repos.getReadme({
        ...input,
        mediaType: { format: 'raw' },
      });
      readme = typeof data === 'string' ? (data as string).slice(0, 262_144) : null;
    } catch {
      readme = null; // no README is a normal state
    }
    return {
      id: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      owner: repo.owner.login,
      ownerAvatarUrl: repo.owner.avatar_url,
      private: repo.private,
      fork: repo.fork,
      archived: repo.archived,
      description: repo.description,
      homepage: repo.homepage,
      language: repo.language,
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      watchers: repo.subscribers_count ?? repo.watchers_count,
      openIssues: repo.open_issues_count,
      defaultBranch: repo.default_branch,
      topics: repo.topics ?? [],
      license: repo.license?.spdx_id ?? repo.license?.name ?? null,
      sizeKb: repo.size,
      url: repo.html_url,
      cloneUrl: repo.clone_url,
      sshUrl: repo.ssh_url,
      pushedAt: repo.pushed_at,
      createdAt: repo.created_at,
      readme,
    };
  }),

  githubRepoContents: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: z.string().max(1024).default(''),
        ref: z.string().max(255).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.getContent(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            path: input.path,
            ref: input.ref,
          }),
        ),
      );
      if (Array.isArray(data)) {
        return {
          kind: 'directory' as const,
          entries: data
            .map((entry) => ({
              name: entry.name,
              path: entry.path,
              type: entry.type,
              size: entry.size,
              sha: entry.sha,
            }))
            .sort((a, b) =>
              a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1,
            ),
        };
      }
      const content =
        'content' in data && typeof data.content === 'string'
          ? Buffer.from(data.content, 'base64')
          : Buffer.alloc(0);
      const binary = content.subarray(0, 8192).includes(0);
      return {
        kind: 'file' as const,
        name: data.name,
        path: data.path,
        size: data.size,
        sha: data.sha,
        binary,
        truncated: content.length > 524_288,
        text: binary ? null : content.subarray(0, 524_288).toString('utf8'),
        downloadUrl: 'download_url' in data ? data.download_url : null,
      };
    }),

  githubBranches: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.paginate(octokit.rest.repos.listBranches, { ...input, per_page: 100 }),
    );
    return data.slice(0, 1000).map((branch) => ({
      name: branch.name,
      sha: branch.commit.sha,
      protected: branch.protected,
    }));
  }),

  githubCommits: protectedProcedure
    .input(
      ownerRepoInput.extend({
        ref: z.string().max(255).optional(),
        path: z.string().max(1024).optional(),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.listCommits(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            sha: input.ref,
            path: input.path,
            page: input.page,
            per_page: input.perPage,
          }),
        ),
      );
      return {
        hasMore: data.length === input.perPage,
        items: data.map((commit) => ({
          sha: commit.sha,
          message: commit.commit.message,
          author: mapUser(commit.author),
          authorName: commit.commit.author?.name ?? 'unknown',
          date: commit.commit.author?.date ?? null,
          verified: commit.commit.verification?.verified ?? false,
          url: commit.html_url,
        })),
      };
    }),
};
