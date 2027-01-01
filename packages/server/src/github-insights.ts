import { filterPackages } from '@dockflow/client/lib/filter-packages';
import { summariseCodeFrequency } from '@dockflow/client/lib/summarise-code-frequency';
import { summariseCommitActivity } from '@dockflow/client/lib/summarise-commit-activity';
import { summarisePackages } from '@dockflow/client/lib/summarise-packages';
import { summariseParticipation } from '@dockflow/client/lib/summarise-participation';
import { summarisePunchCard } from '@dockflow/client/lib/summarise-punch-card';
import { summariseTraffic } from '@dockflow/client/lib/summarise-traffic';
import { PACKAGE_TYPES } from '@dockflow/plugin-forge/functions/github-insights';
import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub insights + packages (parity slice 13, .agents/requirements/github.md
 * §3 Insights / §8 Packages; contract .agents/requirements/github-client.md).
 * Insights aggregates the statistics + traffic endpoints (pulse,
 * contributors, commit activity, code frequency, participation,
 * punch card, traffic views/clones/top paths/referrers, fork network);
 * each section degrades independently — statistics GitHub is still
 * computing (HTTP 202) and traffic without push access answer
 * `unavailable` instead of failing the tab. Packages are owner-scoped
 * in GitHub's API, so listing resolves user-vs-org and can filter to
 * the repository that published each package. Octokit server-side
 * with the signed-in user's token; auto-MCP via the integrations
 * router spread in packages/server/src/trpc.ts.
 */

type Octokit = Awaited<ReturnType<typeof githubClient>>;

const packageTypeInput = z.enum(PACKAGE_TYPES);
const packageInput = z.object({
  owner: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub owner'),
  packageType: packageTypeInput,
  packageName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[@A-Za-z0-9_./-]+$/, 'Invalid package name'),
});

function statusOf(error: unknown): number | undefined {
  return (error as { status?: number })?.status;
}

type Section<T> = { data: T; unavailable: null } | { data: null; unavailable: string };

/** Run one insights section; 202/403/404/422 become `unavailable`. */
async function section<R extends { status: number; data: unknown }>(
  operation: () => Promise<R>,
): Promise<Section<Exclude<R['data'], Record<string, never>>>> {
  try {
    const response = await operation();
    if (response.status === 202) {
      return { data: null, unavailable: 'GitHub is still computing these statistics.' };
    }
    return {
      data: response.data as Exclude<R['data'], Record<string, never>>,
      unavailable: null,
    };
  } catch (error) {
    const status = statusOf(error);
    if (status === 403 || status === 404 || status === 422) {
      return {
        data: null,
        unavailable:
          status === 403
            ? 'Needs push access to this repository.'
            : error instanceof Error
              ? error.message
              : 'Not available for this repository.',
      };
    }
    throw error;
  }
}

async function ownerKind(octokit: Octokit, owner: string): Promise<'org' | 'user'> {
  const { data } = await octokit.rest.users.getByUsername({ username: owner });
  return data.type === 'Organization' ? 'org' : 'user';
}

function mapPackage(pkg: {
  id: number;
  name: string;
  package_type: string;
  visibility: string;
  html_url?: string;
  created_at?: string;
  updated_at?: string;
  owner?: { login?: string; avatar_url?: string } | null | undefined;
  repository?: { full_name?: string; html_url?: string } | null;
}) {
  return {
    id: pkg.id,
    name: pkg.name,
    packageType: pkg.package_type,
    visibility: pkg.visibility,
    htmlUrl: pkg.html_url ?? null,
    createdAt: pkg.created_at ?? null,
    updatedAt: pkg.updated_at ?? null,
    owner: mapUser(pkg.owner),
    repository: pkg.repository?.full_name ?? null,
  };
}

export const githubInsightsProcedures = {
  /** Pulse + contributors + activity + frequency + participation + punch card + traffic + forks. */
  githubInsights: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    return runGithub(async () => {
      const base = { owner: input.owner, repo: input.repo };
      const [
        repoInfo,
        contributors,
        commitActivity,
        codeFrequency,
        participation,
        punchCard,
        views,
        clones,
        topPaths,
        topReferrers,
        forks,
      ] = await Promise.all([
        section(() => octokit.rest.repos.get(base)),
        section(() => octokit.rest.repos.getContributorsStats(base)),
        section(() => octokit.rest.repos.getCommitActivityStats(base)),
        section(() => octokit.rest.repos.getCodeFrequencyStats(base)),
        section(() => octokit.rest.repos.getParticipationStats(base)),
        section(() => octokit.rest.repos.getPunchCardStats(base)),
        section(() => octokit.rest.repos.getViews({ ...base, per: 'day' })),
        section(() => octokit.rest.repos.getClones({ ...base, per: 'day' })),
        section(() => octokit.rest.repos.getTopPaths(base)),
        section(() => octokit.rest.repos.getTopReferrers(base)),
        section(() => octokit.rest.repos.listForks({ ...base, sort: 'newest', per_page: 50 })),
      ]);

      const contributorRows = Array.isArray(contributors.data)
        ? contributors.data
            .map((entry) => ({
              author: mapUser(entry.author),
              totalCommits: entry.total,
              additions: entry.weeks.reduce((sum, week) => sum + (week.a ?? 0), 0),
              deletions: entry.weeks.reduce((sum, week) => sum + (week.d ?? 0), 0),
            }))
            .sort((a, b) => b.totalCommits - a.totalCommits)
            .slice(0, 30)
        : null;
      const activity = Array.isArray(commitActivity.data)
        ? summariseCommitActivity(
            commitActivity.data.map((week) => ({
              weekStart: week.week,
              total: week.total,
              days: week.days,
            })),
          )
        : null;
      const frequency = Array.isArray(codeFrequency.data)
        ? summariseCodeFrequency(
            codeFrequency.data.map(([weekStart = 0, additions = 0, deletions = 0]) => ({
              weekStart,
              additions,
              deletions,
            })),
          )
        : null;

      return {
        pulse: repoInfo.data
          ? {
              stars: repoInfo.data.stargazers_count,
              forks: repoInfo.data.forks_count,
              watchers: repoInfo.data.subscribers_count ?? repoInfo.data.watchers_count,
              openIssues: repoInfo.data.open_issues_count,
              sizeKb: repoInfo.data.size,
              createdAt: repoInfo.data.created_at,
              pushedAt: repoInfo.data.pushed_at,
              commitsLastWeek: activity?.lastWeekTotal ?? null,
              commitsLastFourWeeks: activity?.lastFourWeeksTotal ?? null,
            }
          : null,
        pulseUnavailable: repoInfo.unavailable,
        contributors: contributorRows,
        contributorsUnavailable: contributors.unavailable,
        commitActivity: activity,
        commitActivityUnavailable: commitActivity.unavailable,
        codeFrequency: frequency,
        codeFrequencyUnavailable: codeFrequency.unavailable,
        participation: participation.data
          ? summariseParticipation(participation.data.all, participation.data.owner)
          : null,
        participationUnavailable: participation.unavailable,
        punchCard: Array.isArray(punchCard.data)
          ? summarisePunchCard(punchCard.data as Array<[number, number, number]>)
          : null,
        punchCardUnavailable: punchCard.unavailable,
        views: views.data ? summariseTraffic(views.data.views) : null,
        viewsUnavailable: views.unavailable,
        clones: clones.data ? summariseTraffic(clones.data.clones) : null,
        clonesUnavailable: clones.unavailable,
        topPaths: topPaths.data
          ? topPaths.data.map((path) => ({
              path: path.path,
              title: path.title,
              count: path.count,
              uniques: path.uniques,
            }))
          : null,
        topPathsUnavailable: topPaths.unavailable,
        topReferrers: topReferrers.data
          ? topReferrers.data.map((referrer) => ({
              referrer: referrer.referrer,
              count: referrer.count,
              uniques: referrer.uniques,
            }))
          : null,
        topReferrersUnavailable: topReferrers.unavailable,
        forks: forks.data
          ? forks.data.map((fork) => ({
              fullName: fork.full_name,
              owner: mapUser(fork.owner),
              stars: fork.stargazers_count,
              pushedAt: fork.pushed_at,
              defaultBranch: fork.default_branch,
            }))
          : null,
        forksUnavailable: forks.unavailable,
      };
    });
  }),

  /** Owner packages across types (or one type), optionally filtered to a repository. */
  githubPackages: protectedProcedure
    .input(
      z.object({
        owner: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .regex(/^[A-Za-z0-9-]+$/),
        repo: z
          .string()
          .trim()
          .max(100)
          .regex(/^[A-Za-z0-9_.-]*$/)
          .optional(),
        packageType: packageTypeInput.optional(),
        repositoryOnly: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(async () => {
        const kind = await ownerKind(octokit, input.owner);
        const types = input.packageType ? [input.packageType] : [...PACKAGE_TYPES];
        const lists = await Promise.all(
          types.map(async (packageType) => {
            const result = await section(() =>
              kind === 'org'
                ? octokit.rest.packages.listPackagesForOrganization({
                    org: input.owner,
                    package_type: packageType,
                    per_page: 100,
                  })
                : octokit.rest.packages.listPackagesForUser({
                    username: input.owner,
                    package_type: packageType,
                    per_page: 100,
                  }),
            );
            return Array.isArray(result.data) ? result.data.map(mapPackage) : [];
          }),
        );
        const all = lists.flat();
        const repository =
          input.repositoryOnly && input.repo ? `${input.owner}/${input.repo}` : null;
        const items = filterPackages(all, { repository });
        return {
          ownerKind: kind,
          items,
          summary: summarisePackages(items),
          totalForOwner: all.length,
        };
      });
    }),

  githubPackage: protectedProcedure.input(packageInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    return runGithub(async () => {
      const kind = await ownerKind(octokit, input.owner);
      const { data } =
        kind === 'org'
          ? await octokit.rest.packages.getPackageForOrganization({
              org: input.owner,
              package_type: input.packageType,
              package_name: input.packageName,
            })
          : await octokit.rest.packages.getPackageForUser({
              username: input.owner,
              package_type: input.packageType,
              package_name: input.packageName,
            });
      return { ownerKind: kind, package: mapPackage(data) };
    });
  }),

  githubPackageVersions: protectedProcedure
    .input(packageInput.extend({ state: z.enum(['active', 'deleted']).default('active') }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(async () => {
        const kind = await ownerKind(octokit, input.owner);
        const { data } =
          kind === 'org'
            ? await octokit.rest.packages.getAllPackageVersionsForPackageOwnedByOrg({
                org: input.owner,
                package_type: input.packageType,
                package_name: input.packageName,
                state: input.state,
                per_page: 100,
              })
            : await octokit.rest.packages.getAllPackageVersionsForPackageOwnedByUser({
                username: input.owner,
                package_type: input.packageType,
                package_name: input.packageName,
                state: input.state,
                per_page: 100,
              });
        return {
          ownerKind: kind,
          items: data.map((version) => ({
            id: version.id,
            name: version.name,
            createdAt: version.created_at,
            updatedAt: version.updated_at,
            htmlUrl: version.html_url ?? null,
            metadata: version.metadata ?? null,
          })),
        };
      });
    }),

  githubDeletePackage: protectedProcedure.input(packageInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    return runGithub(async () => {
      const kind = await ownerKind(octokit, input.owner);
      if (kind === 'org') {
        await octokit.rest.packages.deletePackageForOrg({
          org: input.owner,
          package_type: input.packageType,
          package_name: input.packageName,
        });
      } else {
        await octokit.rest.packages.deletePackageForUser({
          username: input.owner,
          package_type: input.packageType,
          package_name: input.packageName,
        });
      }
      return { deleted: input.packageName };
    });
  }),

  githubDeletePackageVersion: protectedProcedure
    .input(packageInput.extend({ versionId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(async () => {
        const kind = await ownerKind(octokit, input.owner);
        if (kind === 'org') {
          await octokit.rest.packages.deletePackageVersionForOrg({
            org: input.owner,
            package_type: input.packageType,
            package_name: input.packageName,
            package_version_id: input.versionId,
          });
        } else {
          await octokit.rest.packages.deletePackageVersionForUser({
            username: input.owner,
            package_type: input.packageType,
            package_name: input.packageName,
            package_version_id: input.versionId,
          });
        }
        return { deletedVersionId: input.versionId };
      });
    }),

  githubRestorePackage: protectedProcedure.input(packageInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    return runGithub(async () => {
      const kind = await ownerKind(octokit, input.owner);
      if (kind === 'org') {
        await octokit.rest.packages.restorePackageForOrg({
          org: input.owner,
          package_type: input.packageType,
          package_name: input.packageName,
        });
      } else {
        await octokit.rest.packages.restorePackageForUser({
          username: input.owner,
          package_type: input.packageType,
          package_name: input.packageName,
        });
      }
      return { restored: input.packageName };
    });
  }),

  githubRestorePackageVersion: protectedProcedure
    .input(packageInput.extend({ versionId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(async () => {
        const kind = await ownerKind(octokit, input.owner);
        if (kind === 'org') {
          await octokit.rest.packages.restorePackageVersionForOrg({
            org: input.owner,
            package_type: input.packageType,
            package_name: input.packageName,
            package_version_id: input.versionId,
          });
        } else {
          await octokit.rest.packages.restorePackageVersionForUser({
            username: input.owner,
            package_type: input.packageType,
            package_name: input.packageName,
            package_version_id: input.versionId,
          });
        }
        return { restoredVersionId: input.versionId };
      });
    }),
};
