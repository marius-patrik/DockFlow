import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, pageInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub profile / social / repository-creation procedures (parity
 * slice 4, .agents/notes/requirements/github.md §1-2; contract
 * .agents/notes/plans/github-client.md). Same rules as packages/server/src/github.ts:
 * Octokit server-side with the signed-in user's token, zod-validated
 * inputs, capped payloads, everything renders in-app.
 */

const loginInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub login');
const repoNameInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_.-]+$/, 'Invalid GitHub repository')
  .refine((value) => value !== '.' && value !== '..', 'Invalid GitHub repository');

/** 404 from a state-check endpoint means "no", not an error. */
async function checkState(operation: () => Promise<unknown>): Promise<boolean> {
  try {
    await operation();
    return true;
  } catch (error) {
    if ((error as { status?: number })?.status === 404) return false;
    throw error;
  }
}

type RepoRow = {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string; avatar_url: string };
  private: boolean;
  fork: boolean;
  archived: boolean;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  default_branch: string;
  topics?: string[];
  html_url: string;
  pushed_at: string | null;
};

const mapRepoRow = (repo: RepoRow) => ({
  id: repo.id,
  name: repo.name,
  fullName: repo.full_name,
  owner: repo.owner.login,
  ownerAvatarUrl: repo.owner.avatar_url,
  private: repo.private,
  fork: repo.fork,
  archived: repo.archived,
  description: repo.description,
  language: repo.language,
  stars: repo.stargazers_count,
  forks: repo.forks_count,
  openIssues: repo.open_issues_count,
  defaultBranch: repo.default_branch,
  topics: repo.topics ?? [],
  url: repo.html_url,
  pushedAt: repo.pushed_at,
});

interface ProfileGraphql {
  user: {
    pinnedItems: {
      nodes: Array<{
        nameWithOwner: string;
        description: string | null;
        stargazerCount: number;
        forkCount: number;
        isPrivate: boolean;
        primaryLanguage: { name: string } | null;
      } | null>;
    };
    contributionsCollection: {
      contributionCalendar: {
        totalContributions: number;
        weeks: Array<{
          contributionDays: Array<{ date: string; contributionCount: number }>;
        }>;
      };
    };
  } | null;
}

export const githubSocialProcedures = {
  /** Viewer or named user profile: identity, pinned repos, contributions. */
  githubProfile: protectedProcedure
    .input(z.object({ login: loginInput.optional() }).optional())
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: user } = await runGithub(() =>
        input?.login
          ? octokit.rest.users.getByUsername({ username: input.login })
          : octokit.rest.users.getAuthenticated(),
      );
      const [viewer, following, graphql] = await Promise.all([
        runGithub(() => octokit.rest.users.getAuthenticated()).then((r) => r.data.login),
        checkState(() =>
          octokit.rest.users.checkPersonIsFollowedByAuthenticated({ username: user.login }),
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github profile in github social',
            error,
            'optional remote data; the fallback renders without it',
          );
          return false;
        }),
        runGithub(() =>
          octokit.graphql<ProfileGraphql>(
            `query($login: String!) {
              user(login: $login) {
                pinnedItems(first: 6, types: REPOSITORY) {
                  nodes { ... on Repository {
                    nameWithOwner description stargazerCount forkCount isPrivate
                    primaryLanguage { name }
                  } }
                }
                contributionsCollection {
                  contributionCalendar {
                    totalContributions
                    weeks { contributionDays { date contributionCount } }
                  }
                }
              }
            }`,
            { login: user.login },
          ),
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github profile in github social',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        }),
      ]);
      const calendar = graphql?.user?.contributionsCollection.contributionCalendar;
      return {
        login: user.login,
        name: user.name,
        avatarUrl: user.avatar_url,
        url: user.html_url,
        bio: user.bio,
        company: user.company,
        location: user.location,
        blog: user.blog || null,
        twitter: user.twitter_username ?? null,
        type: user.type,
        publicRepos: user.public_repos,
        publicGists: user.public_gists,
        followers: user.followers,
        following: user.following,
        createdAt: user.created_at,
        isViewer: viewer === user.login,
        viewerIsFollowing: following,
        pinned: (graphql?.user?.pinnedItems.nodes ?? [])
          .filter((node) => node != null)
          .map((node) => ({
            fullName: node.nameWithOwner,
            description: node.description,
            stars: node.stargazerCount,
            forks: node.forkCount,
            private: node.isPrivate,
            language: node.primaryLanguage?.name ?? null,
          })),
        contributions: calendar
          ? {
              total: calendar.totalContributions,
              // Weekly totals, oldest first, capped to a year of weeks.
              weeks: calendar.weeks
                .slice(-53)
                .map((week) =>
                  week.contributionDays.reduce((sum, day) => sum + day.contributionCount, 0),
                ),
            }
          : null,
      };
    }),

  githubFollowers: protectedProcedure
    .input(z.object({ login: loginInput, ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.users.listFollowersForUser({
          username: input.login,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return { items: data.map(mapUser).filter(Boolean), hasMore: data.length === input.perPage };
    }),

  githubFollowing: protectedProcedure
    .input(z.object({ login: loginInput, ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.users.listFollowingForUser({
          username: input.login,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return { items: data.map(mapUser).filter(Boolean), hasMore: data.length === input.perPage };
    }),

  githubSetFollowing: protectedProcedure
    .input(z.object({ login: loginInput, follow: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        input.follow
          ? octokit.rest.users.follow({ username: input.login })
          : octokit.rest.users.unfollow({ username: input.login }),
      );
      return { login: input.login, following: input.follow };
    }),

  /** Starred repositories for the viewer (or a named user). */
  githubStarred: protectedProcedure
    .input(z.object({ login: loginInput.optional(), ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        input.login
          ? octokit.rest.activity.listReposStarredByUser({
              username: input.login,
              page: input.page,
              per_page: input.perPage,
            })
          : octokit.rest.activity.listReposStarredByAuthenticatedUser({
              page: input.page,
              per_page: input.perPage,
            }),
      );
      return {
        items: (data as RepoRow[]).map(mapRepoRow),
        hasMore: data.length === input.perPage,
      };
    }),

  /** Repositories the viewer watches (subscriptions). */
  githubWatching: protectedProcedure
    .input(z.object({ ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.activity.listWatchedReposForAuthenticatedUser({
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        items: (data as RepoRow[]).map(mapRepoRow),
        hasMore: data.length === input.perPage,
      };
    }),

  /** Star/watch state of one repository for the viewer. */
  githubRepoSocial: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const [starred, subscription] = await Promise.all([
      runGithub(() =>
        checkState(() => octokit.rest.activity.checkRepoIsStarredByAuthenticatedUser(input)),
      ),
      octokit.rest.activity
        .getRepoSubscription(input)
        .then((r) => ({ watching: !r.data.ignored, ignored: r.data.ignored }))
        .catch((error: { status?: number }) => {
          if (error?.status === 404) return { watching: false, ignored: false };
          throw error;
        }),
    ]);
    return { starred, watching: subscription.watching, ignored: subscription.ignored };
  }),

  githubSetStarred: protectedProcedure
    .input(ownerRepoInput.extend({ starred: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { starred, ...repo } = input;
      await runGithub(() =>
        starred
          ? octokit.rest.activity.starRepoForAuthenticatedUser(repo)
          : octokit.rest.activity.unstarRepoForAuthenticatedUser(repo),
      );
      return { starred };
    }),

  githubSetWatching: protectedProcedure
    .input(ownerRepoInput.extend({ watching: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { watching, ...repo } = input;
      await runGithub<unknown>(() =>
        watching
          ? octokit.rest.activity.setRepoSubscription({ ...repo, subscribed: true, ignored: false })
          : octokit.rest.activity.deleteRepoSubscription(repo),
      );
      return { watching };
    }),

  githubForkRepo: protectedProcedure
    .input(
      ownerRepoInput.extend({
        organization: loginInput.optional(),
        name: repoNameInput.optional(),
        defaultBranchOnly: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createFork(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            organization: input.organization,
            name: input.name,
            default_branch_only: input.defaultBranchOnly,
          }),
        ),
      );
      return { fullName: data.full_name, url: data.html_url };
    }),

  githubCreateRepo: protectedProcedure
    .input(
      z.object({
        name: repoNameInput,
        description: z.string().max(350).default(''),
        private: z.boolean().default(true),
        autoInit: z.boolean().default(false),
        gitignoreTemplate: z.string().trim().max(100).optional(),
        licenseTemplate: z.string().trim().max(100).optional(),
        org: loginInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const body = {
        name: input.name,
        description: input.description || undefined,
        private: input.private,
        auto_init: input.autoInit,
        gitignore_template: input.gitignoreTemplate || undefined,
        license_template: input.licenseTemplate || undefined,
      };
      const { data } = await runGithub(() =>
        input.org
          ? octokit.rest.repos.createInOrg(omitUndefined({ org: input.org, ...body }))
          : octokit.rest.repos.createForAuthenticatedUser(omitUndefined(body)),
      );
      return { fullName: data.full_name, url: data.html_url };
    }),

  githubUpdateTopics: protectedProcedure
    .input(
      ownerRepoInput.extend({
        topics: z
          .array(
            z
              .string()
              .trim()
              .toLowerCase()
              .min(1)
              .max(50)
              .regex(/^[a-z0-9][a-z0-9-]*$/, 'Topics are lowercase letters, numbers and hyphens'),
          )
          .max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.replaceAllTopics({
          owner: input.owner,
          repo: input.repo,
          names: [...new Set(input.topics)],
        }),
      );
      return { topics: data.names };
    }),

  githubRateLimit: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() => octokit.rest.rateLimit.get());
    const map = (
      entry: { limit: number; remaining: number; reset: number; used: number } | undefined,
    ) => {
      const value = entry ?? { limit: 0, remaining: 0, reset: 0, used: 0 };
      return {
        limit: value.limit,
        remaining: value.remaining,
        used: value.used,
        resetAt: new Date(value.reset * 1000).toISOString(),
      };
    };
    return {
      core: map(data.resources.core),
      search: map(data.resources.search),
      graphql: map(data.resources.graphql),
    };
  }),
};
