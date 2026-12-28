import { TRPCError } from '@trpc/server';
import { Octokit } from 'octokit';
import { z } from 'zod';
import { mapMinimizedState, NOT_MINIMIZED } from '../lib/github-comment-minimize';
import { githubApiBaseUrl } from '../lib/github-enterprise';
import { summariseChecks } from '../lib/github-remote';
import {
  fetchReviewThreadState,
  normalizeReviewCommentReactions,
  parseSuggestion,
} from '../lib/github-review-threads';
import { omitUndefined } from '../lib/omit-undefined';
import { getStoredGitHubConnection } from './github-auth';
import { fetchCommentMinimizedStates } from './github-minimized-states';
import { protectedProcedure, providerAccessToken } from './procedure';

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

export async function runGithub<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    const status = (error as { status?: number })?.status;
    const headers = (error as { response?: { headers?: Record<string, string> } })?.response
      ?.headers;
    const message = error instanceof Error ? error.message : 'GitHub API request failed';
    const rateLimited = status === 403 && headers?.['x-ratelimit-remaining'] === '0';
    const reset = headers?.['x-ratelimit-reset'];
    throw new TRPCError({
      code: status === 404 ? 'NOT_FOUND' : status === 422 ? 'BAD_REQUEST' : 'BAD_GATEWAY',
      message: rateLimited
        ? `GitHub rate limit reached${reset ? `, resets ${new Date(Number(reset) * 1000).toLocaleTimeString()}` : ''}.`
        : status
          ? `GitHub API ${status}: ${message}`
          : message,
    });
  }
}

const ownerInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub owner');
export const ownerRepoInput = z.object({
  owner: ownerInput,
  repo: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9_.-]+$/, 'Invalid GitHub repository')
    .refine((value) => value !== '.' && value !== '..', 'Invalid GitHub repository'),
});
export const pageInput = {
  page: z.number().int().min(1).max(1000).default(1),
  perPage: z.number().int().min(1).max(100).default(50),
};
export const bodyInput = z.string().max(65_536).default('');

type OctoUser =
  | { login?: string | undefined; avatar_url?: string | undefined }
  | Record<string, never>
  | null
  | undefined;
export const mapUser = (user: OctoUser) =>
  user && 'login' in user && user.login
    ? { login: user.login, avatarUrl: user.avatar_url ?? '' }
    : null;
const mapLabels = (
  labels: Array<string | { name?: string | undefined; color?: string | null }> | undefined,
) =>
  (labels ?? []).map((label) =>
    typeof label === 'string'
      ? { name: label, color: '888888' }
      : { name: label.name ?? '', color: label.color ?? '888888' },
  );

/** Slice 2 (reviews, gists, orgs/teams, discussions, security) inputs. */
const pullNumberInput = ownerRepoInput.extend({ number: z.number().int().positive() });
const reviewEventInput = z.enum(['APPROVE', 'REQUEST_CHANGES', 'COMMENT']);
const gistIdInput = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9]+$/, 'Invalid gist id');
const teamSlugInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Invalid team slug');
const orgTeamInput = z.object({ org: ownerInput, teamSlug: teamSlugInput });
/** GraphQL node ids (discussion/category/thread/comment): base64-ish. */
const nodeIdInput = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_+/=-]+$/, 'Invalid GitHub node id');
const gistFilenameInput = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[^/\\]+$/, 'Invalid gist filename');

/** Value of a settled promise, or the fallback when it rejected. */
const settledValue = <T>(result: PromiseSettledResult<T>, fallback: T): T =>
  result.status === 'fulfilled' ? result.value : fallback;

/** Drop null/undefined entries (GraphQL connection nodes), narrowing the type. */
const compact = <T>(items: Array<T | null | undefined>): T[] =>
  items.filter((item): item is T => item != null);

type GraphqlAuthor = { login: string; avatarUrl: string } | null;
const mapGraphqlAuthor = (author: GraphqlAuthor | undefined) =>
  author ? { login: author.login, avatarUrl: author.avatarUrl } : null;

/** GitHub procedures, spread into the integrations router. */
export const githubProcedures = {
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

  githubIssues: protectedProcedure
    .input(
      ownerRepoInput.extend({
        state: z.enum(['open', 'closed', 'all']).default('open'),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.listForRepo({
          owner: input.owner,
          repo: input.repo,
          state: input.state,
          sort: 'updated',
          direction: 'desc',
          page: input.page,
          per_page: input.perPage,
        }),
      );
      const items = data
        .filter((issue) => !issue.pull_request)
        .map((issue) => ({
          id: issue.id,
          number: issue.number,
          title: issue.title,
          state: issue.state,
          url: issue.html_url,
          author: mapUser(issue.user),
          labels: mapLabels(issue.labels),
          assignees: (issue.assignees ?? []).map(mapUser).filter(Boolean),
          comments: issue.comments,
          createdAt: issue.created_at,
          updatedAt: issue.updated_at,
        }));
      return { items, hasMore: data.length === input.perPage };
    }),

  githubIssue: protectedProcedure
    .input(ownerRepoInput.extend({ number: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: issue } = await runGithub(() =>
        octokit.rest.issues.get({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
        }),
      );
      const comments = await runGithub(() =>
        octokit.paginate(octokit.rest.issues.listComments, {
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          per_page: 100,
        }),
      );
      const minimized = await fetchCommentMinimizedStates(
        (query, variables) => runGithub(() => octokit.graphql(query, variables)),
        comments.map((comment) => comment.node_id),
      );
      return {
        number: issue.number,
        title: issue.title,
        body: issue.body ?? '',
        state: issue.state,
        stateReason: issue.state_reason ?? null,
        url: issue.html_url,
        author: mapUser(issue.user),
        labels: mapLabels(issue.labels),
        assignees: (issue.assignees ?? []).map(mapUser).filter(Boolean),
        milestone: issue.milestone?.title ?? null,
        locked: issue.locked,
        createdAt: issue.created_at,
        updatedAt: issue.updated_at,
        closedAt: issue.closed_at,
        comments: comments.slice(0, 500).map((comment) => ({
          id: comment.id,
          nodeId: comment.node_id ?? null,
          body: comment.body ?? '',
          author: mapUser(comment.user),
          createdAt: comment.created_at,
          updatedAt: comment.updated_at,
          url: comment.html_url,
          ...(minimized.get(comment.node_id) ?? NOT_MINIMIZED),
        })),
      };
    }),

  githubCreateIssue: protectedProcedure
    .input(
      ownerRepoInput.extend({
        title: z.string().trim().min(1).max(256),
        body: bodyInput,
        labels: z.array(z.string().max(50)).max(20).default([]),
        assignees: z.array(ownerInput).max(10).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.create(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            title: input.title,
            body: input.body || undefined,
            labels: input.labels.length ? input.labels : undefined,
            assignees: input.assignees.length ? input.assignees : undefined,
          }),
        ),
      );
      return { number: data.number, url: data.html_url };
    }),

  githubUpdateIssue: protectedProcedure
    .input(
      ownerRepoInput.extend({
        number: z.number().int().positive(),
        title: z.string().trim().min(1).max(256).optional(),
        body: z.string().max(65_536).optional(),
        state: z.enum(['open', 'closed']).optional(),
        stateReason: z.enum(['completed', 'not_planned', 'reopened']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.update(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            issue_number: input.number,
            title: input.title,
            body: input.body,
            state: input.state,
            state_reason: input.stateReason,
          }),
        ),
      );
      return { number: data.number, state: data.state };
    }),

  /** Comment on an issue or a pull request (same GitHub endpoint). */
  githubComment: protectedProcedure
    .input(
      ownerRepoInput.extend({
        number: z.number().int().positive(),
        body: z.string().trim().min(1).max(65_536),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.createComment({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          body: input.body,
        }),
      );
      return {
        id: data.id,
        body: data.body ?? '',
        author: mapUser(data.user),
        createdAt: data.created_at,
        url: data.html_url,
      };
    }),

  githubPullRequests: protectedProcedure
    .input(
      ownerRepoInput.extend({
        state: z.enum(['open', 'closed', 'all']).default('open'),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.list({
          owner: input.owner,
          repo: input.repo,
          state: input.state,
          sort: 'updated',
          direction: 'desc',
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        hasMore: data.length === input.perPage,
        items: data.map((pull) => ({
          id: pull.id,
          number: pull.number,
          title: pull.title,
          state: pull.state,
          url: pull.html_url,
          author: mapUser(pull.user),
          draft: pull.draft ?? false,
          labels: mapLabels(pull.labels),
          headRef: pull.head.ref,
          baseRef: pull.base.ref,
          createdAt: pull.created_at,
          updatedAt: pull.updated_at,
          mergedAt: pull.merged_at,
        })),
      };
    }),

  githubPullRequest: protectedProcedure
    .input(ownerRepoInput.extend({ number: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const { data: pull } = await runGithub(() =>
        octokit.rest.pulls.get({ ...base, pull_number: input.number }),
      );
      const [comments, reviews, files, checks] = await Promise.all([
        runGithub(() =>
          octokit.paginate(octokit.rest.issues.listComments, {
            ...base,
            issue_number: input.number,
            per_page: 100,
          }),
        ),
        runGithub(() =>
          octokit.paginate(octokit.rest.pulls.listReviews, {
            ...base,
            pull_number: input.number,
            per_page: 100,
          }),
        ),
        runGithub(() =>
          octokit.paginate(octokit.rest.pulls.listFiles, {
            ...base,
            pull_number: input.number,
            per_page: 100,
          }),
        ),
        runGithub(() =>
          octokit.rest.checks.listForRef({ ...base, ref: pull.head.sha, per_page: 100 }),
        ).catch(() => null),
      ]);
      const minimized = await fetchCommentMinimizedStates(
        (query, variables) => runGithub(() => octokit.graphql(query, variables)),
        comments.map((comment) => comment.node_id),
      );
      return {
        number: pull.number,
        title: pull.title,
        body: pull.body ?? '',
        state: pull.state,
        draft: pull.draft ?? false,
        merged: pull.merged,
        mergeable: pull.mergeable,
        mergeableState: pull.mergeable_state,
        url: pull.html_url,
        author: mapUser(pull.user),
        labels: mapLabels(pull.labels),
        assignees: (pull.assignees ?? []).map(mapUser).filter(Boolean),
        milestone: pull.milestone?.title ?? null,
        locked: pull.locked ?? false,
        requestedReviewers: (pull.requested_reviewers ?? []).map(mapUser).filter(Boolean),
        headRef: pull.head.ref,
        headSha: pull.head.sha,
        baseRef: pull.base.ref,
        additions: pull.additions,
        deletions: pull.deletions,
        changedFiles: pull.changed_files,
        commits: pull.commits,
        createdAt: pull.created_at,
        updatedAt: pull.updated_at,
        mergedAt: pull.merged_at,
        comments: comments.slice(0, 500).map((comment) => ({
          id: comment.id,
          nodeId: comment.node_id ?? null,
          body: comment.body ?? '',
          author: mapUser(comment.user),
          createdAt: comment.created_at,
          url: comment.html_url,
          ...(minimized.get(comment.node_id) ?? NOT_MINIMIZED),
        })),
        reviews: reviews.map((review) => ({
          id: review.id,
          state: review.state,
          body: review.body ?? '',
          author: mapUser(review.user),
          submittedAt: review.submitted_at ?? null,
        })),
        files: files.slice(0, 300).map((file) => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          patch: file.patch ? file.patch.slice(0, 65_536) : null,
        })),
        checks: (checks?.data.check_runs ?? []).map((check) => ({
          id: check.id,
          name: check.name,
          status: check.status,
          conclusion: check.conclusion,
          startedAt: check.started_at,
          completedAt: check.completed_at,
          url: check.html_url,
        })),
      };
    }),

  githubCreatePullRequest: protectedProcedure
    .input(
      ownerRepoInput.extend({
        title: z.string().trim().min(1).max(256),
        body: bodyInput,
        head: z.string().trim().min(1).max(255),
        base: z.string().trim().min(1).max(255),
        draft: z.boolean().default(false),
        labels: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
        reviewers: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
        /** Verification dry-run: validate + echo, never call pulls.create. */
        dryRun: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.dryRun) {
        return { number: 0, url: '', dryRun: true as const };
      }
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.create(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            title: input.title,
            body: input.body || undefined,
            head: input.head,
            base: input.base,
            draft: input.draft,
          }),
        ),
      );
      // Labels/reviewers are best-effort follow-ups: the PR exists either
      // way, and a scope gap must not report creation as failed.
      if (input.labels.length > 0) {
        await runGithub(() =>
          octokit.rest.issues.addLabels({
            owner: input.owner,
            repo: input.repo,
            issue_number: data.number,
            labels: input.labels,
          }),
        ).catch(() => undefined);
      }
      if (input.reviewers.length > 0) {
        await runGithub(() =>
          octokit.rest.pulls.requestReviewers({
            owner: input.owner,
            repo: input.repo,
            pull_number: data.number,
            reviewers: input.reviewers,
          }),
        ).catch(() => undefined);
      }
      return { number: data.number, url: data.html_url, dryRun: false as const };
    }),

  /** PR state for the current branch — Source Control branch card. */
  githubBranchPullRequest: protectedProcedure
    .input(ownerRepoInput.extend({ branch: z.string().trim().min(1).max(255) }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const { data: pulls } = await runGithub(() =>
        octokit.rest.pulls.list({
          ...base,
          state: 'open',
          head: `${input.owner}:${input.branch}`,
          per_page: 5,
        }),
      );
      const pull = pulls[0];
      if (!pull) return null;
      const [checks, reviews] = await Promise.all([
        runGithub(() =>
          octokit.rest.checks.listForRef({ ...base, ref: pull.head.sha, per_page: 100 }),
        ).catch(() => null),
        runGithub(() =>
          octokit.rest.pulls.listReviews({ ...base, pull_number: pull.number, per_page: 100 }),
        ).catch(() => null),
      ]);
      const checkRuns = (checks?.data.check_runs ?? []).map((check) => ({
        name: check.name,
        status: check.status,
        conclusion: check.conclusion,
        url: check.html_url,
      }));
      const latestByReviewer = new Map<string, string>();
      for (const review of reviews?.data ?? []) {
        if (review.user?.login && review.state !== 'COMMENTED') {
          latestByReviewer.set(review.user.login, review.state);
        }
      }
      const reviewDecision = [...latestByReviewer.values()].includes('CHANGES_REQUESTED')
        ? 'changes-requested'
        : [...latestByReviewer.values()].includes('APPROVED')
          ? 'approved'
          : 'pending';
      return {
        number: pull.number,
        title: pull.title,
        state: pull.state,
        draft: pull.draft ?? false,
        url: pull.html_url,
        baseRef: pull.base.ref,
        checks: summariseChecks(checkRuns),
        checkRuns,
        reviewDecision,
      };
    }),

  /** Create-PR dialog metadata: default branch, labels, collaborators. */
  githubRepoMeta: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const base = { owner: input.owner, repo: input.repo };
    const [{ data: repo }, labels, collaborators] = await Promise.all([
      runGithub(() => octokit.rest.repos.get(base)),
      runGithub(() => octokit.rest.issues.listLabelsForRepo({ ...base, per_page: 100 })).catch(
        () => null,
      ),
      runGithub(() => octokit.rest.repos.listCollaborators({ ...base, per_page: 100 })).catch(
        () => null,
      ),
    ]);
    return {
      defaultBranch: repo.default_branch,
      labels: (labels?.data ?? []).map((label) => ({ name: label.name, color: label.color })),
      collaborators: (collaborators?.data ?? []).map((user) => ({
        login: user.login,
        avatarUrl: user.avatar_url,
      })),
    };
  }),

  githubMergePullRequest: protectedProcedure
    .input(
      ownerRepoInput.extend({
        number: z.number().int().positive(),
        method: z.enum(['merge', 'squash', 'rebase']).default('merge'),
        commitTitle: z.string().max(256).optional(),
        commitMessage: z.string().max(8192).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.merge(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            pull_number: input.number,
            merge_method: input.method,
            commit_title: input.commitTitle,
            commit_message: input.commitMessage,
          }),
        ),
      );
      return { merged: data.merged, sha: data.sha, message: data.message };
    }),

  githubActionRuns: protectedProcedure
    .input(ownerRepoInput.extend({ ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.actions.listWorkflowRunsForRepo({
          owner: input.owner,
          repo: input.repo,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        total: data.total_count,
        hasMore: input.page * input.perPage < data.total_count,
        items: data.workflow_runs.map((run) => ({
          id: run.id,
          name: run.name ?? run.display_title,
          displayTitle: run.display_title,
          runNumber: run.run_number,
          status: run.status,
          conclusion: run.conclusion,
          branch: run.head_branch,
          event: run.event,
          actor: mapUser(run.actor),
          createdAt: run.created_at,
          updatedAt: run.updated_at,
          url: run.html_url,
        })),
      };
    }),

  githubActionRun: protectedProcedure
    .input(ownerRepoInput.extend({ runId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const [{ data: run }, jobs] = await Promise.all([
        runGithub(() => octokit.rest.actions.getWorkflowRun({ ...base, run_id: input.runId })),
        runGithub(() =>
          octokit.paginate(octokit.rest.actions.listJobsForWorkflowRun, {
            ...base,
            run_id: input.runId,
            per_page: 100,
          }),
        ),
      ]);
      return {
        id: run.id,
        name: run.name ?? run.display_title,
        displayTitle: run.display_title,
        runNumber: run.run_number,
        status: run.status,
        conclusion: run.conclusion,
        branch: run.head_branch,
        event: run.event,
        actor: mapUser(run.actor),
        createdAt: run.created_at,
        url: run.html_url,
        jobs: jobs.map((job) => ({
          id: job.id,
          name: job.name,
          status: job.status,
          conclusion: job.conclusion,
          startedAt: job.started_at,
          completedAt: job.completed_at,
          url: job.html_url,
          steps: (job.steps ?? []).map((step) => ({
            name: step.name,
            status: step.status,
            conclusion: step.conclusion,
            number: step.number,
          })),
        })),
      };
    }),

  githubReleases: protectedProcedure
    .input(ownerRepoInput.extend({ ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.listReleases({
          owner: input.owner,
          repo: input.repo,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        hasMore: data.length === input.perPage,
        items: data.map((release) => ({
          id: release.id,
          tag: release.tag_name,
          name: release.name,
          body: release.body ?? '',
          draft: release.draft,
          prerelease: release.prerelease,
          author: mapUser(release.author),
          createdAt: release.created_at,
          publishedAt: release.published_at,
          url: release.html_url,
          assets: release.assets.map((asset) => ({
            id: asset.id,
            name: asset.name,
            size: asset.size,
            downloads: asset.download_count,
            downloadUrl: asset.browser_download_url,
          })),
        })),
      };
    }),

  githubNotifications: protectedProcedure
    .input(
      z
        .object({
          all: z.boolean().default(false),
          participating: z.boolean().default(false),
          ...pageInput,
        })
        .optional(),
    )
    .query(async ({ ctx, input: rawInput }) => {
      const input = { all: false, participating: false, page: 1, perPage: 50, ...rawInput };
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.activity.listNotificationsForAuthenticatedUser({
          all: input.all,
          participating: input.participating,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        hasMore: data.length === input.perPage,
        items: data.map((notification) => ({
          id: notification.id,
          unread: notification.unread,
          reason: notification.reason,
          updatedAt: notification.updated_at,
          lastReadAt: notification.last_read_at,
          subjectTitle: notification.subject.title,
          subjectType: notification.subject.type,
          subjectUrl: notification.subject.url,
          latestCommentUrl: notification.subject.latest_comment_url,
          repoFullName: notification.repository.full_name,
          repoPrivate: notification.repository.private,
        })),
      };
    }),

  githubMarkNotificationRead: protectedProcedure
    .input(z.object({ threadId: z.string().regex(/^\d+$/).max(20) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.activity.markThreadAsRead({ thread_id: Number(input.threadId) }),
      );
      return { ok: true };
    }),

  githubMarkAllNotificationsRead: protectedProcedure.mutation(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() => octokit.rest.activity.markNotificationsAsRead({}));
    return { ok: true };
  }),

  githubSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(256),
        type: z.enum(['repositories', 'issues']).default('repositories'),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.type === 'repositories') {
        const { data } = await runGithub(() =>
          octokit.rest.search.repos({
            q: input.query,
            page: input.page,
            per_page: input.perPage,
          }),
        );
        return {
          total: data.total_count,
          repositories: data.items.map((repo) => ({
            id: repo.id,
            fullName: repo.full_name,
            description: repo.description,
            language: repo.language,
            stars: repo.stargazers_count,
            private: repo.private,
            url: repo.html_url,
          })),
          issues: [],
        };
      }
      const { data } = await runGithub(() =>
        octokit.rest.search.issuesAndPullRequests({
          q: input.query,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        total: data.total_count,
        repositories: [],
        issues: data.items.map((issue) => ({
          id: issue.id,
          number: issue.number,
          title: issue.title,
          state: issue.state,
          isPullRequest: Boolean(issue.pull_request),
          author: mapUser(issue.user),
          url: issue.html_url,
          repoFullName: issue.repository_url.split('/').slice(-2).join('/'),
          updatedAt: issue.updated_at,
        })),
      };
    }),

  // --- Pull request reviews -------------------------------------------------

  githubSubmitReview: protectedProcedure
    .input(pullNumberInput.extend({ event: reviewEventInput, body: bodyInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.createReview(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            pull_number: input.number,
            event: input.event,
            body: input.body || undefined,
          }),
        ),
      );
      return { id: data.id, state: data.state };
    }),

  /** Pending review: createReview with comments and no event. */
  githubCreatePendingReview: protectedProcedure
    .input(
      pullNumberInput.extend({
        body: z.string().max(65_536).optional(),
        comments: z
          .array(
            z.object({
              path: z.string().trim().min(1).max(1024),
              line: z.number().int().positive(),
              side: z.enum(['LEFT', 'RIGHT']),
              body: z.string().trim().min(1).max(65_536),
            }),
          )
          .max(50)
          .default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.createReview(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            pull_number: input.number,
            body: input.body || undefined,
            comments: input.comments.length ? input.comments : undefined,
          }),
        ),
      );
      return { id: data.id, state: data.state };
    }),

  githubSubmitPendingReview: protectedProcedure
    .input(
      pullNumberInput.extend({
        reviewId: z.number().int().positive(),
        event: reviewEventInput,
        body: bodyInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.submitReview(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            pull_number: input.number,
            review_id: input.reviewId,
            event: input.event,
            body: input.body || undefined,
          }),
        ),
      );
      return { id: data.id, state: data.state };
    }),

  githubDeletePendingReview: protectedProcedure
    .input(pullNumberInput.extend({ reviewId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.pulls.deletePendingReview({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
          review_id: input.reviewId,
        }),
      );
      return { ok: true };
    }),

  githubRequestReviewers: protectedProcedure
    .input(
      pullNumberInput.extend({
        reviewers: z.array(ownerInput).max(15).default([]),
        teamReviewers: z.array(teamSlugInput).max(15).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.requestReviewers(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            pull_number: input.number,
            reviewers: input.reviewers.length ? input.reviewers : undefined,
            team_reviewers: input.teamReviewers.length ? input.teamReviewers : undefined,
          }),
        ),
      );
      return {
        requestedReviewers: (data.requested_reviewers ?? []).map(mapUser).filter(Boolean),
        requestedTeams: (data.requested_teams ?? []).map((team) => ({
          slug: team.slug,
          name: team.name,
        })),
      };
    }),

  githubReviewComments: protectedProcedure.input(pullNumberInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const [data, threadState, viewerLogin] = await Promise.all([
      runGithub(() =>
        octokit.paginate(octokit.rest.pulls.listReviewComments, {
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
          per_page: 100,
        }),
      ),
      // REST review comments carry no thread id/resolution; GraphQL
      // reviewThreads supplies both (slice 43), empty map on failure.
      fetchReviewThreadState(
        (query, variables) => runGithub(() => octokit.graphql(query, variables)),
        input.owner,
        input.repo,
        input.number,
      ),
      // Viewer identity gates edit/delete on own comments (slice 46);
      // best-effort — unknown viewer simply offers no such actions.
      octokit.rest.users
        .getAuthenticated()
        .then(({ data: viewer }) => viewer.login)
        .catch(() => null),
    ]);
    const minimized = await fetchCommentMinimizedStates(
      (query, variables) => runGithub(() => octokit.graphql(query, variables)),
      data.map((comment) => comment.node_id),
    );
    return {
      viewerLogin,
      items: data.slice(0, 1000).map((comment) => {
        const thread = threadState.get(Number(comment.id));
        return {
          id: comment.id,
          body: comment.body ?? '',
          author: mapUser(comment.user),
          path: comment.path,
          line: comment.line ?? comment.original_line ?? null,
          startLine: comment.start_line ?? comment.original_start_line ?? null,
          side: comment.side ?? null,
          createdAt: comment.created_at,
          inReplyToId: comment.in_reply_to_id ?? null,
          url: comment.html_url,
          threadId: thread?.threadId ?? null,
          isResolved: thread?.isResolved ?? null,
          isOutdated: thread?.isOutdated ?? null,
          suggestion: parseSuggestion(comment.body ?? ''),
          nodeId: comment.node_id ?? null,
          updatedAt: comment.updated_at ?? comment.created_at,
          reactions: normalizeReviewCommentReactions(comment.reactions),
          ...(minimized.get(comment.node_id) ?? NOT_MINIMIZED),
        };
      }),
    };
  }),

  githubReplyReviewComment: protectedProcedure
    .input(
      pullNumberInput.extend({
        commentId: z.number().int().positive(),
        body: z.string().trim().min(1).max(65_536),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.createReplyForReviewComment({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
          comment_id: input.commentId,
          body: input.body,
        }),
      );
      return {
        id: data.id,
        body: data.body ?? '',
        author: mapUser(data.user),
        createdAt: data.created_at,
      };
    }),

  githubResolveReviewThread: protectedProcedure
    .input(z.object({ threadId: nodeIdInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          `mutation ($input: ResolveReviewThreadInput!) {
            resolveReviewThread(input: $input) { thread { id isResolved } }
          }`,
          { input: { threadId: input.threadId } },
        ),
      );
      return { ok: true };
    }),

  // --- Gists ----------------------------------------------------------------

  githubGists: protectedProcedure
    .input(z.object({ filter: z.enum(['own', 'starred']).default('own') }).optional())
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        input?.filter === 'starred'
          ? octokit.paginate(octokit.rest.gists.listStarred, { per_page: 100 })
          : octokit.paginate(octokit.rest.gists.list, { per_page: 100 }),
      );
      return {
        items: data.slice(0, 500).map((gist) => ({
          id: gist.id,
          description: gist.description,
          public: gist.public,
          owner: mapUser(gist.owner),
          files: Object.values(gist.files ?? {})
            .filter(Boolean)
            .map((file) => ({
              filename: file.filename ?? '',
              language: file.language ?? null,
              size: file.size ?? 0,
            })),
          comments: gist.comments,
          createdAt: gist.created_at,
          updatedAt: gist.updated_at,
          url: gist.html_url,
        })),
      };
    }),

  githubGist: protectedProcedure
    .input(z.object({ id: gistIdInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: gist } = await runGithub(() => octokit.rest.gists.get({ gist_id: input.id }));
      const [comments, starred] = await Promise.all([
        runGithub(() =>
          octokit.paginate(octokit.rest.gists.listComments, {
            gist_id: input.id,
            per_page: 100,
          }),
        ).catch(() => []),
        octokit.rest.gists
          .checkIsStarred({ gist_id: input.id })
          .then(() => true)
          .catch(() => false),
      ]);
      return {
        id: gist.id,
        description: gist.description,
        public: gist.public,
        owner: mapUser(gist.owner),
        files: Object.values(gist.files ?? {}).flatMap((file) =>
          file
            ? [
                {
                  filename: file.filename ?? '',
                  language: file.language ?? null,
                  size: file.size ?? 0,
                  content: (file.content ?? '').slice(0, 1_000_000),
                  truncated: (file.truncated ?? false) || (file.content?.length ?? 0) > 1_000_000,
                },
              ]
            : [],
        ),
        commentsList: comments.slice(0, 500).map((comment) => ({
          id: comment.id,
          body: comment.body ?? '',
          author: mapUser(comment.user),
          createdAt: comment.created_at,
        })),
        history: (gist.history ?? []).map((entry) => ({
          version: entry.version ?? '',
          committedAt: entry.committed_at ?? '',
          changeStatus: {
            additions: entry.change_status?.additions ?? 0,
            deletions: entry.change_status?.deletions ?? 0,
            total: entry.change_status?.total ?? 0,
          },
        })),
        createdAt: gist.created_at,
        updatedAt: gist.updated_at,
        url: gist.html_url,
        starred,
      };
    }),

  githubCreateGist: protectedProcedure
    .input(
      z.object({
        description: z.string().max(4096).default(''),
        public: z.boolean().default(false),
        files: z
          .array(
            z.object({
              filename: gistFilenameInput,
              content: z.string().min(1).max(1_000_000),
            }),
          )
          .min(1)
          .max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.gists.create(
          omitUndefined({
            description: input.description || undefined,
            public: input.public,
            files: Object.fromEntries(
              input.files.map((file) => [file.filename, { content: file.content }]),
            ),
          }),
        ),
      );
      return { id: data.id ?? '' };
    }),

  /** A file with content: null deletes that file from the gist. */
  githubUpdateGist: protectedProcedure
    .input(
      z.object({
        id: gistIdInput,
        description: z.string().max(4096).optional(),
        files: z
          .array(
            z.object({
              filename: gistFilenameInput,
              content: z.string().max(1_000_000).nullable(),
            }),
          )
          .max(20)
          .default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.gists.update(
          omitUndefined({
            gist_id: input.id,
            description: input.description,
            // Octokit's type omits the null-deletes-file form the API accepts.
            files: input.files.length
              ? (Object.fromEntries(
                  input.files.map((file) => [
                    file.filename,
                    file.content === null ? null : { content: file.content },
                  ]),
                ) as Record<string, { content: string }>)
              : undefined,
          }),
        ),
      );
      return { id: data.id ?? '' };
    }),

  githubDeleteGist: protectedProcedure
    .input(z.object({ id: gistIdInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() => octokit.rest.gists.delete({ gist_id: input.id }));
      return { ok: true };
    }),

  githubStarGist: protectedProcedure
    .input(z.object({ id: gistIdInput, starred: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        input.starred
          ? octokit.rest.gists.star({ gist_id: input.id })
          : octokit.rest.gists.unstar({ gist_id: input.id }),
      );
      return { ok: true, starred: input.starred };
    }),

  githubForkGist: protectedProcedure
    .input(z.object({ id: gistIdInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() => octokit.rest.gists.fork({ gist_id: input.id }));
      return { id: data.id ?? '' };
    }),

  githubCommentGist: protectedProcedure
    .input(z.object({ id: gistIdInput, body: z.string().trim().min(1).max(65_536) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.gists.createComment({ gist_id: input.id, body: input.body }),
      );
      return {
        id: data.id,
        body: data.body ?? '',
        author: mapUser(data.user),
        createdAt: data.created_at,
      };
    }),

  // --- Organizations and teams ----------------------------------------------

  githubOrgs: protectedProcedure.input(z.object({}).optional()).query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const [orgsResult, membershipsResult] = await Promise.allSettled([
      runGithub(() =>
        octokit.paginate(octokit.rest.orgs.listForAuthenticatedUser, { per_page: 100 }),
      ),
      octokit.paginate(octokit.rest.orgs.listMembershipsForAuthenticatedUser, {
        state: 'active',
        per_page: 100,
      }),
    ]);
    if (orgsResult.status === 'rejected') throw orgsResult.reason;
    const roleByLogin = new Map(
      settledValue(membershipsResult, []).map((membership) => [
        membership.organization.login,
        membership.role as string,
      ]),
    );
    return {
      items: orgsResult.value.slice(0, 500).map((org) => ({
        login: org.login,
        avatarUrl: org.avatar_url,
        description: org.description,
        role: roleByLogin.get(org.login) ?? null,
      })),
    };
  }),

  /**
   * Org detail. Members/teams/repos/outside collaborators/invitations are
   * permission-gated to different degrees, so each is best-effort: a
   * rejected part comes back empty instead of failing the whole view.
   */
  githubOrg: protectedProcedure
    .input(z.object({ org: ownerInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: org } = await runGithub(() => octokit.rest.orgs.get({ org: input.org }));
      const [members, teams, repos, outside, invitations] = await Promise.allSettled([
        octokit.paginate(octokit.rest.orgs.listMembers, { org: input.org, per_page: 100 }),
        octokit.paginate(octokit.rest.teams.list, { org: input.org, per_page: 100 }),
        octokit.paginate(octokit.rest.repos.listForOrg, {
          org: input.org,
          type: 'all',
          sort: 'updated',
          per_page: 100,
        }),
        octokit.paginate(octokit.rest.orgs.listOutsideCollaborators, {
          org: input.org,
          per_page: 100,
        }),
        octokit.paginate(octokit.rest.orgs.listPendingInvitations, {
          org: input.org,
          per_page: 100,
        }),
      ]);
      return {
        login: org.login,
        name: org.name ?? null,
        avatarUrl: org.avatar_url,
        description: org.description,
        blog: org.blog ?? null,
        location: org.location ?? null,
        publicRepos: org.public_repos,
        privateRepos: org.total_private_repos ?? null,
        followers: org.followers ?? 0,
        following: org.following ?? 0,
        createdAt: org.created_at,
        url: org.html_url,
        members: settledValue(members, [])
          .slice(0, 500)
          .map((member) => ({
            login: member.login,
            avatarUrl: member.avatar_url,
            role: null as string | null,
          })),
        teams: settledValue(teams, [])
          .slice(0, 500)
          .map((team) => ({
            id: team.id,
            slug: team.slug,
            name: team.name,
            description: team.description,
            privacy: team.privacy ?? null,
            parentSlug: team.parent?.slug ?? null,
            membersCount: (team as { members_count?: number }).members_count ?? null,
            reposCount: (team as { repos_count?: number }).repos_count ?? null,
          })),
        repos: settledValue(repos, [])
          .slice(0, 500)
          .map((repo) => ({
            name: repo.name,
            fullName: repo.full_name,
            private: repo.private,
            description: repo.description,
            language: repo.language,
            stars: repo.stargazers_count,
            updatedAt: repo.updated_at,
          })),
        outsideCollaborators: settledValue(outside, []).slice(0, 500).map(mapUser).filter(Boolean),
        invitations: settledValue(invitations, [])
          .slice(0, 500)
          .map((invitation) => ({
            id: invitation.id,
            login: invitation.login,
            email: invitation.email,
            role: invitation.role,
            createdAt: invitation.created_at,
          })),
      };
    }),

  githubCreateTeam: protectedProcedure
    .input(
      z.object({
        org: ownerInput,
        name: z.string().trim().min(1).max(100),
        description: z.string().max(4096).optional(),
        privacy: z.enum(['closed', 'secret']).default('closed'),
        parentTeamId: z.number().int().positive().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.teams.create(
          omitUndefined({
            org: input.org,
            name: input.name,
            description: input.description,
            privacy: input.privacy,
            parent_team_id: input.parentTeamId,
          }),
        ),
      );
      return { id: data.id, slug: data.slug, name: data.name };
    }),

  githubUpdateTeam: protectedProcedure
    .input(
      orgTeamInput.extend({
        name: z.string().trim().min(1).max(100).optional(),
        description: z.string().max(4096).optional(),
        privacy: z.enum(['closed', 'secret']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.teams.updateInOrg(
          omitUndefined({
            org: input.org,
            team_slug: input.teamSlug,
            name: input.name,
            description: input.description,
            privacy: input.privacy,
          }),
        ),
      );
      return { id: data.id, slug: data.slug, name: data.name };
    }),

  githubDeleteTeam: protectedProcedure.input(orgTeamInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.rest.teams.deleteInOrg({ org: input.org, team_slug: input.teamSlug }),
    );
    return { ok: true };
  }),

  /** Members with their team role (one membership lookup each, cap 100). */
  githubTeamMembers: protectedProcedure.input(orgTeamInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const members = await runGithub(() =>
      octokit.paginate(octokit.rest.teams.listMembersInOrg, {
        org: input.org,
        team_slug: input.teamSlug,
        per_page: 100,
      }),
    );
    const capped = members.slice(0, 100);
    const roles = await Promise.allSettled(
      capped.map((member) =>
        octokit.rest.teams.getMembershipForUserInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          username: member.login,
        }),
      ),
    );
    return {
      items: capped.map((member, index) => ({
        login: member.login,
        avatarUrl: member.avatar_url,
        role:
          roles[index]?.status === 'fulfilled' ? (roles[index].value.data.role as string) : null,
      })),
    };
  }),

  githubAddTeamMember: protectedProcedure
    .input(
      orgTeamInput.extend({
        username: ownerInput,
        role: z.enum(['member', 'maintainer']).default('member'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.teams.addOrUpdateMembershipForUserInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          username: input.username,
          role: input.role,
        }),
      );
      return { state: data.state, role: data.role };
    }),

  githubRemoveTeamMember: protectedProcedure
    .input(orgTeamInput.extend({ username: ownerInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.teams.removeMembershipForUserInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          username: input.username,
        }),
      );
      return { ok: true };
    }),

  githubTeamRepos: protectedProcedure.input(orgTeamInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const repos = await runGithub(() =>
      octokit.paginate(octokit.rest.teams.listReposInOrg, {
        org: input.org,
        team_slug: input.teamSlug,
        per_page: 100,
      }),
    );
    return {
      items: repos.slice(0, 500).map((repo) => ({
        fullName: repo.full_name,
        private: repo.private,
        permissions: {
          admin: repo.permissions?.admin ?? false,
          push: repo.permissions?.push ?? false,
          pull: repo.permissions?.pull ?? false,
        },
      })),
    };
  }),

  githubSetTeamRepo: protectedProcedure
    .input(
      orgTeamInput.extend({
        owner: ownerInput,
        repo: ownerRepoInput.shape.repo,
        permission: z.enum(['pull', 'triage', 'push', 'maintain', 'admin']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.teams.addOrUpdateRepoPermissionsInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          owner: input.owner,
          repo: input.repo,
          permission: input.permission,
        }),
      );
      return { ok: true };
    }),

  githubRemoveTeamRepo: protectedProcedure
    .input(orgTeamInput.extend({ owner: ownerInput, repo: ownerRepoInput.shape.repo }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.teams.removeRepoInOrg({
          org: input.org,
          team_slug: input.teamSlug,
          owner: input.owner,
          repo: input.repo,
        }),
      );
      return { ok: true };
    }),

  githubOrgMemberRole: protectedProcedure
    .input(
      z.object({
        org: ownerInput,
        username: ownerInput,
        role: z.enum(['admin', 'member']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.orgs.setMembershipForUser({
          org: input.org,
          username: input.username,
          role: input.role,
        }),
      );
      return { state: data.state, role: data.role };
    }),

  githubRemoveOrgMember: protectedProcedure
    .input(z.object({ org: ownerInput, username: ownerInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.orgs.removeMember({ org: input.org, username: input.username }),
      );
      return { ok: true };
    }),

  // --- Discussions (GraphQL; no REST surface) --------------------------------

  githubDiscussions: protectedProcedure
    .input(ownerRepoInput.extend({ categoryId: nodeIdInput.optional() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      type Response = {
        repository: {
          id: string;
          discussionCategories: {
            nodes: Array<{
              id: string;
              name: string;
              emoji: string;
              description: string | null;
              isAnswerable: boolean;
            } | null>;
          };
          discussions: {
            nodes: Array<{
              id: string;
              number: number;
              title: string;
              author: GraphqlAuthor;
              category: { id: string; name: string };
              comments: { totalCount: number };
              upvoteCount: number;
              createdAt: string;
              updatedAt: string;
              closed: boolean;
              answerChosenAt: string | null;
              url: string;
            } | null>;
          };
        } | null;
      };
      const data = await runGithub(() =>
        octokit.graphql<Response>(
          `query ($owner: String!, $repo: String!, $categoryId: ID) {
            repository(owner: $owner, name: $repo) {
              id
              discussionCategories(first: 50) {
                nodes { id name emoji description isAnswerable }
              }
              discussions(first: 50, categoryId: $categoryId, orderBy: { field: UPDATED_AT, direction: DESC }) {
                nodes {
                  id number title
                  author { login avatarUrl }
                  category { id name }
                  comments { totalCount }
                  upvoteCount createdAt updatedAt closed answerChosenAt url
                }
              }
            }
          }`,
          { owner: input.owner, repo: input.repo, categoryId: input.categoryId ?? null },
        ),
      );
      if (!data.repository) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Repository not found' });
      }
      return {
        repositoryId: data.repository.id,
        categories: compact(data.repository.discussionCategories.nodes).map((category) => ({
          id: category.id,
          name: category.name,
          emoji: category.emoji,
          description: category.description,
          isAnswerable: category.isAnswerable,
        })),
        items: compact(data.repository.discussions.nodes).map((discussion) => ({
          id: discussion.id,
          number: discussion.number,
          title: discussion.title,
          author: mapGraphqlAuthor(discussion.author),
          category: discussion.category,
          comments: discussion.comments.totalCount,
          upvotes: discussion.upvoteCount,
          createdAt: discussion.createdAt,
          updatedAt: discussion.updatedAt,
          closed: discussion.closed,
          answerChosenAt: discussion.answerChosenAt,
          url: discussion.url,
        })),
      };
    }),

  githubDiscussion: protectedProcedure
    .input(ownerRepoInput.extend({ number: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      type ReactionGroupNode = {
        content: string;
        viewerHasReacted: boolean;
        reactors: { totalCount: number };
      };
      type CommentNode = {
        id: string;
        body: string;
        author: GraphqlAuthor;
        createdAt: string;
        isAnswer: boolean;
        upvoteCount: number;
        viewerHasUpvoted: boolean;
        viewerCanUpdate: boolean;
        viewerCanDelete: boolean;
        isMinimized: boolean;
        minimizedReason: string | null;
        viewerCanMinimize: boolean;
        reactionGroups: ReactionGroupNode[] | null;
        replies: {
          nodes: Array<{
            id: string;
            body: string;
            author: GraphqlAuthor;
            createdAt: string;
            isAnswer: boolean;
            upvoteCount: number;
            viewerHasUpvoted: boolean;
            viewerCanUpdate: boolean;
            viewerCanDelete: boolean;
            isMinimized: boolean;
            minimizedReason: string | null;
            viewerCanMinimize: boolean;
            reactionGroups: ReactionGroupNode[] | null;
          } | null>;
        };
      };
      type Response = {
        repository: {
          discussion: {
            id: string;
            number: number;
            title: string;
            body: string;
            author: GraphqlAuthor;
            category: { id: string; name: string };
            createdAt: string;
            closed: boolean;
            locked: boolean;
            upvoteCount: number;
            viewerHasUpvoted: boolean;
            viewerCanClose: boolean;
            viewerCanDelete: boolean;
            viewerCanLabel: boolean;
            url: string;
            labels: { nodes: Array<{ id: string; name: string; color: string } | null> } | null;
            reactionGroups: ReactionGroupNode[] | null;
            poll: {
              question: string;
              totalVoteCount: number;
              viewerHasVoted: boolean;
              options: {
                nodes: Array<{
                  id: string;
                  option: string;
                  totalVoteCount: number;
                  viewerHasVoted: boolean;
                } | null>;
              };
            } | null;
            comments: { nodes: Array<CommentNode | null> };
          } | null;
        } | null;
      };
      const data = await runGithub(() =>
        octokit.graphql<Response>(
          `query ($owner: String!, $repo: String!, $number: Int!) {
            repository(owner: $owner, name: $repo) {
              discussion(number: $number) {
                id number title body
                author { login avatarUrl }
                category { id name }
                createdAt closed locked upvoteCount viewerHasUpvoted
                viewerCanClose viewerCanDelete viewerCanLabel url
                labels(first: 50) { nodes { id name color } }
                reactionGroups { content viewerHasReacted reactors { totalCount } }
                poll {
                  question totalVoteCount viewerHasVoted
                  options(first: 20) { nodes { id option totalVoteCount viewerHasVoted } }
                }
                comments(first: 100) {
                  nodes {
                    id body createdAt isAnswer upvoteCount viewerHasUpvoted
                    viewerCanUpdate viewerCanDelete
                    isMinimized minimizedReason viewerCanMinimize
                    reactionGroups { content viewerHasReacted reactors { totalCount } }
                    author { login avatarUrl }
                    replies(first: 50) {
                      nodes {
                        id body createdAt isAnswer upvoteCount viewerHasUpvoted
                        viewerCanUpdate viewerCanDelete
                        isMinimized minimizedReason viewerCanMinimize
                        reactionGroups { content viewerHasReacted reactors { totalCount } }
                        author { login avatarUrl }
                      }
                    }
                  }
                }
              }
            }
          }`,
          { owner: input.owner, repo: input.repo, number: input.number },
        ),
      );
      const discussion = data.repository?.discussion;
      if (!discussion) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Discussion not found' });
      }
      const mapReactions = (groups: ReactionGroupNode[] | null) =>
        (groups ?? []).map((group) => ({
          content: group.content,
          count: group.reactors.totalCount,
          viewerHasReacted: group.viewerHasReacted,
        }));
      return {
        id: discussion.id,
        number: discussion.number,
        title: discussion.title,
        body: discussion.body,
        author: mapGraphqlAuthor(discussion.author),
        category: discussion.category,
        createdAt: discussion.createdAt,
        closed: discussion.closed,
        locked: discussion.locked,
        upvotes: discussion.upvoteCount,
        viewerHasUpvoted: discussion.viewerHasUpvoted,
        viewerCanClose: discussion.viewerCanClose,
        viewerCanDelete: discussion.viewerCanDelete,
        viewerCanLabel: discussion.viewerCanLabel,
        url: discussion.url,
        labels: compact(discussion.labels?.nodes ?? []),
        reactions: mapReactions(discussion.reactionGroups),
        poll: discussion.poll
          ? {
              question: discussion.poll.question,
              totalVoteCount: discussion.poll.totalVoteCount,
              viewerHasVoted: discussion.poll.viewerHasVoted,
              options: compact(discussion.poll.options.nodes),
            }
          : null,
        comments: compact(discussion.comments.nodes).map((comment) => ({
          id: comment.id,
          body: comment.body,
          author: mapGraphqlAuthor(comment.author),
          createdAt: comment.createdAt,
          isAnswer: comment.isAnswer,
          upvotes: comment.upvoteCount,
          viewerHasUpvoted: comment.viewerHasUpvoted,
          viewerCanUpdate: comment.viewerCanUpdate,
          viewerCanDelete: comment.viewerCanDelete,
          ...mapMinimizedState(comment),
          reactions: mapReactions(comment.reactionGroups),
          replies: compact(comment.replies.nodes).map((reply) => ({
            id: reply.id,
            body: reply.body,
            author: mapGraphqlAuthor(reply.author),
            createdAt: reply.createdAt,
            isAnswer: reply.isAnswer,
            upvotes: reply.upvoteCount,
            viewerHasUpvoted: reply.viewerHasUpvoted,
            viewerCanUpdate: reply.viewerCanUpdate,
            viewerCanDelete: reply.viewerCanDelete,
            ...mapMinimizedState(reply),
            reactions: mapReactions(reply.reactionGroups),
          })),
        })),
      };
    }),

  githubCreateDiscussion: protectedProcedure
    .input(
      z.object({
        repositoryId: nodeIdInput,
        categoryId: nodeIdInput,
        title: z.string().trim().min(1).max(256),
        body: z.string().trim().min(1).max(65_536),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<{ createDiscussion: { discussion: { number: number } } }>(
          `mutation ($input: CreateDiscussionInput!) {
            createDiscussion(input: $input) { discussion { number } }
          }`,
          { input },
        ),
      );
      return { number: data.createDiscussion.discussion.number };
    }),

  githubCommentDiscussion: protectedProcedure
    .input(
      z.object({
        discussionId: nodeIdInput,
        body: z.string().trim().min(1).max(65_536),
        replyToId: nodeIdInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<{ addDiscussionComment: { comment: { id: string } } }>(
          `mutation ($input: AddDiscussionCommentInput!) {
            addDiscussionComment(input: $input) { comment { id } }
          }`,
          {
            input: {
              discussionId: input.discussionId,
              body: input.body,
              ...(input.replyToId ? { replyToId: input.replyToId } : {}),
            },
          },
        ),
      );
      return { id: data.addDiscussionComment.comment.id };
    }),

  githubMarkDiscussionAnswer: protectedProcedure
    .input(z.object({ commentId: nodeIdInput, unmark: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        input.unmark
          ? octokit.graphql(
              `mutation ($input: UnmarkDiscussionCommentAsAnswerInput!) {
                unmarkDiscussionCommentAsAnswer(input: $input) { discussion { id } }
              }`,
              { input: { id: input.commentId } },
            )
          : octokit.graphql(
              `mutation ($input: MarkDiscussionCommentAsAnswerInput!) {
                markDiscussionCommentAsAnswer(input: $input) { discussion { id } }
              }`,
              { input: { id: input.commentId } },
            ),
      );
      return { ok: true };
    }),

  githubUpdateDiscussion: protectedProcedure
    .input(
      z.object({
        discussionId: nodeIdInput,
        title: z.string().trim().min(1).max(256).optional(),
        body: z.string().max(65_536).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          `mutation ($input: UpdateDiscussionInput!) {
            updateDiscussion(input: $input) { discussion { id } }
          }`,
          {
            input: {
              discussionId: input.discussionId,
              ...(input.title !== undefined ? { title: input.title } : {}),
              ...(input.body !== undefined ? { body: input.body } : {}),
            },
          },
        ),
      );
      return { ok: true };
    }),

  // --- Security alerts --------------------------------------------------------
  // Dependabot / code scanning / secret scanning share one list shape.
  // Feature-disabled or permission-gated repos answer 403/404/422; that is
  // a normal state for the security tab, so it returns `unavailable`
  // instead of throwing. Other failures still go through runGithub.

  githubSecurityAlerts: protectedProcedure
    .input(
      ownerRepoInput.extend({
        kind: z.enum(['dependabot', 'code-scanning', 'secret-scanning']),
        state: z.enum(['open', 'dismissed', 'fixed', 'auto_dismissed', 'resolved']).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, per_page: 100 };
      type Item = {
        number: number;
        state: string;
        createdAt: string;
        updatedAt: string;
        url: string;
        summary: string;
        severity: string | null;
        detail: string;
      };
      const lines = (parts: Array<string | null | undefined>) => parts.filter(Boolean).join('\n');
      const fetchItems = async (): Promise<Item[]> => {
        if (input.kind === 'dependabot') {
          const state = input.state && input.state !== 'resolved' ? input.state : undefined;
          const alerts = await octokit.paginate(octokit.rest.dependabot.listAlertsForRepo, {
            ...base,
            state,
          });
          return alerts.slice(0, 500).map((alert) => ({
            number: alert.number,
            state: alert.state,
            createdAt: alert.created_at,
            updatedAt: alert.updated_at,
            url: alert.html_url,
            summary: alert.security_advisory?.summary ?? 'Dependabot alert',
            severity: alert.security_advisory?.severity ?? null,
            detail: lines([
              alert.dependency?.package
                ? `Package: ${alert.dependency.package.name} (${alert.dependency.package.ecosystem})`
                : null,
              alert.dependency?.manifest_path
                ? `Manifest: ${alert.dependency.manifest_path}`
                : null,
              alert.security_advisory?.cve_id ? `CVE: ${alert.security_advisory.cve_id}` : null,
              alert.security_advisory?.ghsa_id ? `GHSA: ${alert.security_advisory.ghsa_id}` : null,
              alert.security_vulnerability?.vulnerable_version_range
                ? `Vulnerable: ${alert.security_vulnerability.vulnerable_version_range}`
                : null,
              alert.security_vulnerability?.first_patched_version?.identifier
                ? `Patched in: ${alert.security_vulnerability.first_patched_version.identifier}`
                : null,
              alert.dismissed_reason ? `Dismissed: ${alert.dismissed_reason}` : null,
            ]),
          }));
        }
        if (input.kind === 'code-scanning') {
          const state =
            input.state === 'open' || input.state === 'dismissed' || input.state === 'fixed'
              ? input.state
              : undefined;
          const alerts = await octokit.paginate(
            octokit.rest.codeScanning.listAlertsForRepo,
            omitUndefined({ ...base, state }),
          );
          return alerts.slice(0, 500).map((alert) => {
            const location = alert.most_recent_instance?.location;
            return {
              number: alert.number,
              state: alert.state ?? '',
              createdAt: alert.created_at,
              updatedAt: alert.updated_at ?? alert.created_at,
              url: alert.html_url,
              summary: alert.rule?.description ?? alert.rule?.id ?? 'Code scanning alert',
              severity: alert.rule?.security_severity_level ?? alert.rule?.severity ?? null,
              detail: lines([
                alert.rule?.id ? `Rule: ${alert.rule.id}` : null,
                alert.rule?.full_description,
                alert.tool?.name
                  ? `Tool: ${alert.tool.name}${alert.tool.version ? ` ${alert.tool.version}` : ''}`
                  : null,
                location?.path
                  ? `Location: ${location.path}${location.start_line ? `:${location.start_line}` : ''}`
                  : null,
                alert.most_recent_instance?.message?.text,
                alert.dismissed_reason ? `Dismissed: ${alert.dismissed_reason}` : null,
              ]),
            };
          });
        }
        const state =
          input.state === 'open' || input.state === 'resolved' ? input.state : undefined;
        const alerts = await octokit.paginate(octokit.rest.secretScanning.listAlertsForRepo, {
          ...base,
          state,
        });
        return alerts.slice(0, 500).map((alert) => ({
          number: alert.number ?? 0,
          state: alert.state ?? '',
          createdAt: alert.created_at ?? '',
          updatedAt: alert.updated_at ?? alert.created_at ?? '',
          url: alert.html_url ?? '',
          summary: alert.secret_type_display_name ?? alert.secret_type ?? 'Secret scanning alert',
          severity: null,
          detail: lines([
            alert.secret_type ? `Type: ${alert.secret_type}` : null,
            alert.validity ? `Validity: ${alert.validity}` : null,
            alert.resolution ? `Resolution: ${alert.resolution}` : null,
            alert.push_protection_bypassed ? 'Push protection was bypassed' : null,
          ]),
        }));
      };
      try {
        return { items: await fetchItems(), unavailable: null as string | null };
      } catch (error) {
        const status = (error as { status?: number })?.status;
        if (status === 403 || status === 404 || status === 422) {
          return {
            items: [] as Item[],
            unavailable: error instanceof Error ? error.message : 'Security alerts unavailable',
          };
        }
        return runGithub(async () => {
          throw error;
        });
      }
    }),

  githubDismissSecurityAlert: protectedProcedure
    .input(
      ownerRepoInput.extend({
        kind: z.enum(['dependabot', 'code-scanning', 'secret-scanning']),
        number: z.number().int().positive(),
        reason: z.string().trim().max(100).optional(),
        comment: z.string().max(8192).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, alert_number: input.number };
      // Free-form client reason -> each API's enum (normalised key lookup).
      const key = (input.reason ?? '').toLowerCase().replace(/[\s-]+/g, '_');
      const pick = <T extends string>(map: Record<string, T>, fallback: T): T => {
        if (!key) return fallback;
        const mapped = map[key];
        if (!mapped) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Invalid dismiss reason "${input.reason}". Valid: ${Object.keys(map).join(', ')}`,
          });
        }
        return mapped;
      };
      if (input.kind === 'dependabot') {
        const dismissedReason = pick(
          {
            fix_started: 'fix_started',
            inaccurate: 'inaccurate',
            false_positive: 'inaccurate',
            no_bandwidth: 'no_bandwidth',
            not_used: 'not_used',
            tolerable_risk: 'tolerable_risk',
            wont_fix: 'tolerable_risk',
            "won't_fix": 'tolerable_risk',
          } as const,
          'tolerable_risk',
        );
        const { data } = await runGithub(() =>
          octokit.rest.dependabot.updateAlert(
            omitUndefined({
              ...base,
              state: 'dismissed' as const,
              dismissed_reason: dismissedReason,
              dismissed_comment: input.comment,
            }),
          ),
        );
        return { ok: true, state: data.state };
      }
      if (input.kind === 'code-scanning') {
        const dismissedReason = pick(
          {
            false_positive: 'false positive',
            wont_fix: "won't fix",
            "won't_fix": "won't fix",
            used_in_tests: 'used in tests',
          } as const,
          "won't fix",
        );
        const { data } = await runGithub(() =>
          octokit.rest.codeScanning.updateAlert(
            omitUndefined({
              ...base,
              state: 'dismissed' as const,
              dismissed_reason: dismissedReason,
              dismissed_comment: input.comment,
            }),
          ),
        );
        return { ok: true, state: data.state };
      }
      const resolution = pick(
        {
          false_positive: 'false_positive',
          wont_fix: 'wont_fix',
          "won't_fix": 'wont_fix',
          revoked: 'revoked',
          used_in_tests: 'used_in_tests',
        } as const,
        'wont_fix',
      );
      const { data } = await runGithub(() =>
        octokit.rest.secretScanning.updateAlert(
          omitUndefined({
            ...base,
            state: 'resolved' as const,
            resolution,
            resolution_comment: input.comment,
          }),
        ),
      );
      return { ok: true, state: data.state };
    }),
};
 * Migration barrel: implementation split one function/group per file
 * into src/server/github/ (client, inputs, mappers, procedure groups
 * in original order); public API unchanged for importers.
export { githubClient } from './github/github-client';
export { bodyInput, ownerRepoInput, pageInput } from './github/github-inputs';
export { mapUser } from './github/github-mappers';
export { githubProcedures } from './github/github-procedures';
export { runGithub } from './github/run-github';
