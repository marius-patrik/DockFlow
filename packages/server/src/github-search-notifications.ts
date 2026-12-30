import { buildSearchQuery } from '@dockflow/client/lib/build-search-query';
import { GITHUB_SEARCH_TYPES } from '@dockflow/client/lib/github-search';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, pageInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub global search + notification thread management (parity slice 9,
 * .agents/notes/requirements/github.md §11-12; contract .agents/notes/plans/github-client.md).
 * One search procedure across code/repos/issues/PRs/users/orgs/commits/
 * discussions with a unified item shape; notification done/save-adjacent
 * thread actions, thread + repository subscriptions, unread count for
 * the shell badge. Octokit server-side; auto-MCP via the integrations
 * router spread in packages/server/src/trpc.ts.
 */

const threadIdInput = z.object({ threadId: z.string().regex(/^\d+$/).max(20) });

const searchSortInput = z
  .enum(['best-match', 'updated', 'created', 'stars', 'forks', 'comments', 'reactions'])
  .default('best-match');

interface DiscussionSearchData {
  search: {
    discussionCount: number;
    nodes: Array<{
      number: number;
      title: string;
      createdAt: string;
      updatedAt: string;
      author: { login: string; avatarUrl: string } | null;
      repository: { nameWithOwner: string };
      category: { name: string } | null;
      comments: { totalCount: number };
      answer: { id: string } | null;
    } | null>;
  };
}

export const githubSearchNotificationsProcedures = {
  /**
   * Global search across every GitHub surface. Items are a unified
   * shape; `kind` says how the client routes a click in-app.
   */
  githubGlobalSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(256),
        type: z.enum(GITHUB_SEARCH_TYPES).default('repositories'),
        sort: searchSortInput,
        order: z.enum(['desc', 'asc']).default('desc'),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const q = buildSearchQuery(input.type, input.query);
      const paging = { page: input.page, per_page: input.perPage };
      const sort = input.sort === 'best-match' ? undefined : (input.sort as never);
      const order = input.sort === 'best-match' ? undefined : input.order;

      switch (input.type) {
        case 'code': {
          const { data } = await runGithub(() =>
            octokit.rest.search.code({ q, ...paging, mediaType: { format: 'text-match' } }),
          );
          return {
            total: data.total_count,
            incomplete: data.incomplete_results,
            items: data.items.map((item) => ({
              kind: 'code' as const,
              id: `${item.repository.full_name}:${item.path}:${item.sha}`,
              title: item.path,
              subtitle: item.repository.full_name,
              repoFullName: item.repository.full_name,
              path: item.path,
              fragments: (
                (item as { text_matches?: Array<{ fragment?: string }> }).text_matches ?? []
              )
                .map((match) => match.fragment ?? '')
                .filter(Boolean)
                .slice(0, 3),
            })),
          };
        }
        case 'repositories': {
          const { data } = await runGithub(() =>
            octokit.rest.search.repos(omitUndefined({ q, ...paging, sort, order })),
          );
          return {
            total: data.total_count,
            incomplete: data.incomplete_results,
            items: data.items.map((repo) => ({
              kind: 'repository' as const,
              id: String(repo.id),
              title: repo.full_name,
              subtitle: repo.description ?? '',
              repoFullName: repo.full_name,
              language: repo.language,
              stars: repo.stargazers_count,
              forks: repo.forks_count,
              private: repo.private,
              updatedAt: repo.updated_at,
            })),
          };
        }
        case 'issues':
        case 'pulls': {
          const { data } = await runGithub(() =>
            octokit.rest.search.issuesAndPullRequests(omitUndefined({ q, ...paging, sort, order })),
          );
          return {
            total: data.total_count,
            incomplete: data.incomplete_results,
            items: data.items.map((issue) => ({
              kind: (issue.pull_request ? 'pull' : 'issue') as 'pull' | 'issue',
              id: String(issue.id),
              title: issue.title,
              subtitle: `#${issue.number} · ${issue.state}`,
              repoFullName: issue.repository_url.split('/').slice(-2).join('/'),
              number: issue.number,
              state: issue.state,
              draft: Boolean((issue as { draft?: boolean }).draft),
              author: mapUser(issue.user),
              labels: issue.labels.map((label) =>
                typeof label === 'string'
                  ? { name: label, color: '888888' }
                  : { name: label.name ?? '', color: label.color ?? '888888' },
              ),
              comments: issue.comments,
              updatedAt: issue.updated_at,
            })),
          };
        }
        case 'users':
        case 'orgs': {
          const { data } = await runGithub(() =>
            octokit.rest.search.users(omitUndefined({ q, ...paging, sort, order })),
          );
          return {
            total: data.total_count,
            incomplete: data.incomplete_results,
            items: data.items.map((user) => ({
              kind: (user.type === 'Organization' ? 'org' : 'user') as 'org' | 'user',
              id: String(user.id),
              title: user.login,
              subtitle: user.type,
              login: user.login,
              avatarUrl: user.avatar_url,
            })),
          };
        }
        case 'commits': {
          const { data } = await runGithub(() =>
            octokit.rest.search.commits(omitUndefined({ q, ...paging, sort, order })),
          );
          return {
            total: data.total_count,
            incomplete: data.incomplete_results,
            items: data.items.map((commit) => ({
              kind: 'commit' as const,
              id: commit.sha,
              title: commit.commit.message.split('\n')[0] ?? commit.sha.slice(0, 7),
              subtitle: `${commit.repository.full_name} · ${commit.sha.slice(0, 7)}`,
              repoFullName: commit.repository.full_name,
              sha: commit.sha,
              author: mapUser(commit.author),
              authorName: commit.commit.author?.name ?? '',
              date: commit.commit.author?.date ?? null,
            })),
          };
        }
        case 'discussions': {
          const data = await runGithub(() =>
            octokit.graphql<DiscussionSearchData>(
              `query ($q: String!, $first: Int!) {
                search(query: $q, type: DISCUSSION, first: $first) {
                  discussionCount
                  nodes {
                    ... on Discussion {
                      number title createdAt updatedAt
                      author { login avatarUrl }
                      repository { nameWithOwner }
                      category { name }
                      comments { totalCount }
                      answer { id }
                    }
                  }
                }
              }`,
              { q, first: Math.min(input.perPage, 100) },
            ),
          );
          return {
            total: data.search.discussionCount,
            incomplete: false,
            items: data.search.nodes
              .filter((node): node is NonNullable<typeof node> => Boolean(node))
              .map((node) => ({
                kind: 'discussion' as const,
                id: `${node.repository.nameWithOwner}#${node.number}`,
                title: node.title,
                subtitle: `#${node.number} · ${node.category?.name ?? 'Discussion'}${node.answer ? ' · answered' : ''}`,
                repoFullName: node.repository.nameWithOwner,
                number: node.number,
                author: node.author
                  ? { login: node.author.login, avatarUrl: node.author.avatarUrl }
                  : null,
                comments: node.comments.totalCount,
                updatedAt: node.updatedAt,
              })),
          };
        }
      }
    }),

  /** Unread notification count for the shell/pinned-app badge (capped). */
  githubUnreadNotificationCount: protectedProcedure.query(async ({ ctx }) => {
    // Badge poll (60s, shell-wide): GitHub not connected is a normal
    // state, not an error — answer empty instead of 412 console spam.
    let octokit: Awaited<ReturnType<typeof githubClient>>;
    try {
      octokit = await githubClient(ctx.headers, ctx.session.user.id);
    } catch (error) {
      if (error instanceof TRPCError && error.code === 'PRECONDITION_FAILED') {
        return { count: 0, capped: false };
      }
      throw error;
    }
    const { data } = await runGithub(() =>
      octokit.rest.activity.listNotificationsForAuthenticatedUser({
        all: false,
        per_page: 100,
      }),
    );
    return { count: data.length, capped: data.length >= 100 };
  }),

  /** Mark a notification thread done (removes it from the inbox). */
  githubMarkNotificationDone: protectedProcedure
    .input(threadIdInput)
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.activity.markThreadAsDone({ thread_id: Number(input.threadId) }),
      );
      return { ok: true };
    }),

  /** Thread subscription state (subscribed / ignored / none). */
  githubNotificationSubscription: protectedProcedure
    .input(threadIdInput)
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      try {
        const { data } = await octokit.rest.activity.getThreadSubscriptionForAuthenticatedUser({
          thread_id: Number(input.threadId),
        });
        return { subscribed: data.subscribed, ignored: data.ignored, reason: data.reason };
      } catch (error) {
        if ((error as { status?: number })?.status === 404)
          return { subscribed: false, ignored: false, reason: null };
        return runGithub(() => Promise.reject(error));
      }
    }),

  /** Subscribe to / ignore a notification thread. */
  githubSetNotificationSubscription: protectedProcedure
    .input(threadIdInput.extend({ ignored: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.activity.setThreadSubscription({
          thread_id: Number(input.threadId),
          ignored: input.ignored,
        }),
      );
      return { subscribed: data.subscribed, ignored: data.ignored };
    }),

  /** Unsubscribe from a notification thread entirely. */
  githubDeleteNotificationSubscription: protectedProcedure
    .input(threadIdInput)
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.activity.deleteThreadSubscription({
          thread_id: Number(input.threadId),
        }),
      );
      return { ok: true };
    }),

  /** Repository watch state: watching / participating-only / ignored / none. */
  githubRepoSubscription: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    try {
      const { data } = await octokit.rest.activity.getRepoSubscription(input);
      return { subscribed: data.subscribed, ignored: data.ignored, reason: data.reason };
    } catch (error) {
      if ((error as { status?: number })?.status === 404)
        return { subscribed: false, ignored: false, reason: null };
      return runGithub(() => Promise.reject(error));
    }
  }),

  /**
   * Set repository notification level. subscribed=true watches all
   * activity; ignored=true mutes; both false = participating only
   * (GitHub's custom/participating default).
   */
  githubSetRepoSubscription: protectedProcedure
    .input(
      ownerRepoInput.extend({
        subscribed: z.boolean(),
        ignored: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() => octokit.rest.activity.setRepoSubscription(input));
      return { subscribed: data.subscribed, ignored: data.ignored };
    }),

  /** Remove the repository subscription (back to participating only). */
  githubDeleteRepoSubscription: protectedProcedure
    .input(ownerRepoInput)
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() => octokit.rest.activity.deleteRepoSubscription(input));
      return { ok: true };
    }),
};
