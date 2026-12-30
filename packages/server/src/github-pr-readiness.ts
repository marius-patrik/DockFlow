import { actionsRunIdFromDetailsUrl } from '@dockflow/client/lib/actions-run-id-from-details-url';
import { distinctOwners } from '@dockflow/client/lib/distinct-owners';
import { mergeGuidance } from '@dockflow/client/lib/merge-guidance';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ownersForFiles } from '@dockflow/client/lib/owners-for-files';
import { parseClosingReferences } from '@dockflow/client/lib/parse-closing-references';
import { parseCodeowners } from '@dockflow/client/lib/parse-codeowners';
import { reviewState } from '@dockflow/client/lib/review-state';
import { summariseAnnotations } from '@dockflow/client/lib/summarise-annotations';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub pull-request merge readiness (parity slice 15,
 * .agents/notes/requirements/github.md §6; contract .agents/notes/plans/github-client.md):
 * mergeability + conflicts guidance, update branch, auto-merge and
 * merge queue (GraphQL — REST has no endpoints for either), CODEOWNERS
 * owners for the changed files + required-review state from branch
 * protection, linked closing issues, and check-run detail
 * (output + annotations) with re-run. Sections that GitHub may not
 * expose (no branch protection, no CODEOWNERS, GraphQL fields)
 * degrade independently instead of failing the card. Octokit
 * server-side with the signed-in user's token; auto-MCP via the
 * integrations router spread in packages/server/src/trpc.ts.
 */

type Octokit = Awaited<ReturnType<typeof githubClient>>;

const pullInput = ownerRepoInput.extend({ number: z.number().int().positive() });

function statusOf(error: unknown): number | undefined {
  return (error as { status?: number | undefined })?.status;
}

interface ReadinessGraphql {
  repository: {
    pullRequest: {
      id: string;
      reviewDecision: string | null;
      mergeStateStatus: string | null;
      autoMergeRequest: {
        enabledAt: string;
        mergeMethod: string;
        enabledBy: { login: string } | null;
      } | null;
      mergeQueueEntry: {
        position: number;
        state: string;
        estimatedTimeToMerge: number | null;
        enqueuedAt: string;
      } | null;
      closingIssuesReferences: {
        nodes: Array<{
          number: number;
          title: string;
          state: string;
          url: string;
          repository: { nameWithOwner: string };
        }>;
      } | null;
    } | null;
  } | null;
}

async function readinessGraphql(
  octokit: Octokit,
  owner: string,
  repo: string,
  number: number,
): Promise<ReadinessGraphql['repository']> {
  try {
    const data = await runGithub(() =>
      octokit.graphql<ReadinessGraphql>(
        `query ($owner: String!, $repo: String!, $number: Int!) {
          repository(owner: $owner, name: $repo) {
            pullRequest(number: $number) {
              id
              reviewDecision
              mergeStateStatus
              autoMergeRequest {
                enabledAt
                mergeMethod
                enabledBy { login }
              }
              mergeQueueEntry {
                position
                state
                estimatedTimeToMerge
                enqueuedAt
              }
              closingIssuesReferences(first: 50) {
                nodes {
                  number
                  title
                  state
                  url
                  repository { nameWithOwner }
                }
              }
            }
          }
        }`,
        { owner, repo, number },
      ),
    );
    return data.repository;
  } catch (error) {
    ignoreCaughtError(
      'data in github pr readiness',
      error,
      'optional remote data; the fallback renders without it',
    );
    return null;
  }
}

const CODEOWNERS_PATHS = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'];

async function codeownersFile(
  octokit: Octokit,
  owner: string,
  repo: string,
  ref: string,
): Promise<{ path: string; text: string } | null> {
  for (const path of CODEOWNERS_PATHS) {
    try {
      const { data } = await octokit.rest.repos.getContent({ owner, repo, path, ref });
      if (Array.isArray(data) || data.type !== 'file' || !('content' in data)) continue;
      if (data.size > 262_144) continue;
      return { path, text: Buffer.from(data.content, 'base64').toString('utf8') };
    } catch (error) {
      if (statusOf(error) === 404) continue;
      throw error;
    }
  }
  return null;
}

export const githubPrReadinessProcedures = {
  githubPullRequestReadiness: protectedProcedure.input(pullInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const base = { owner: input.owner, repo: input.repo };
    const { data: pull } = await runGithub(() =>
      octokit.rest.pulls.get({ ...base, pull_number: input.number }),
    );
    const [compare, files, reviews, graphql, codeowners, protection] = await Promise.all([
      runGithub(() =>
        octokit.rest.repos.compareCommitsWithBasehead({
          ...base,
          basehead: `${pull.base.sha}...${pull.head.sha}`,
        }),
      ).catch((error: unknown) => {
        ignoreCaughtError(
          'github pull request readiness in github pr readiness',
          error,
          'optional remote data; the fallback renders without it',
        );
        return null;
      }),
      runGithub(() =>
        octokit.paginate(octokit.rest.pulls.listFiles, {
          ...base,
          pull_number: input.number,
          per_page: 100,
        }),
      ).catch((error: unknown) => {
        ignoreCaughtError(
          'github pull request readiness in github pr readiness',
          error,
          'optional remote data; the fallback renders without it',
        );
        return [];
      }),
      runGithub(() =>
        octokit.paginate(octokit.rest.pulls.listReviews, {
          ...base,
          pull_number: input.number,
          per_page: 100,
        }),
      ).catch((error: unknown) => {
        ignoreCaughtError(
          'github pull request readiness in github pr readiness',
          error,
          'optional remote data; the fallback renders without it',
        );
        return [];
      }),
      readinessGraphql(octokit, input.owner, input.repo, input.number),
      runGithub(() => codeownersFile(octokit, input.owner, input.repo, pull.base.ref)).catch(
        (error: unknown) => {
          ignoreCaughtError(
            'github pull request readiness in github pr readiness',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        },
      ),
      runGithub(() =>
        octokit.rest.repos.getBranchProtection({ ...base, branch: pull.base.ref }),
      ).catch((error: unknown) => {
        ignoreCaughtError(
          'github pull request readiness in github pr readiness',
          error,
          'optional remote data; the fallback renders without it',
        );
        return null;
      }),
    ]);

    const behindBy = compare?.data.behind_by ?? null;
    const guidance = mergeGuidance({
      mergeable: pull.mergeable,
      mergeableState: pull.mergeable_state,
      draft: pull.draft ?? false,
      behindBy,
    });
    const rules = codeowners ? parseCodeowners(codeowners.text) : [];
    const fileOwners = ownersForFiles(
      rules,
      files.slice(0, 300).map((file) => file.filename),
    );
    const owners = distinctOwners(fileOwners);
    const requiredReviews = protection?.data.required_pull_request_reviews;
    const reviewsSummary = reviewState({
      reviews: reviews.map((review) => ({
        author: review.user?.login ?? null,
        state: review.state,
      })),
      requestedReviewers: (pull.requested_reviewers ?? [])
        .map((reviewer) => reviewer.login)
        .filter(Boolean),
      requestedTeams: (pull.requested_teams ?? []).map((team) => team.slug).filter(Boolean),
      requiredApprovals: requiredReviews?.required_approving_review_count ?? null,
      requireCodeOwnerReviews: requiredReviews?.require_code_owner_reviews ?? null,
      codeOwners: owners,
    });
    const pr = graphql?.pullRequest;
    const linkedFromGraphql = (pr?.closingIssuesReferences?.nodes ?? []).map((issue) => ({
      owner: issue.repository.nameWithOwner.split('/')[0] ?? input.owner,
      repo: issue.repository.nameWithOwner.split('/')[1] ?? input.repo,
      number: issue.number,
      title: issue.title as string | null,
      state: issue.state as string | null,
    }));
    const linked =
      linkedFromGraphql.length > 0
        ? linkedFromGraphql
        : parseClosingReferences(pull.body ?? '', input.owner, input.repo).map((reference) => ({
            owner: reference.owner,
            repo: reference.repo,
            number: reference.number,
            title: null,
            state: null,
          }));

    return {
      state: pull.state,
      draft: pull.draft ?? false,
      merged: pull.merged,
      mergeable: pull.mergeable,
      mergeableState: pull.mergeable_state,
      rebaseable: pull.rebaseable ?? null,
      behindBy,
      aheadBy: compare?.data.ahead_by ?? null,
      headRef: pull.head.ref,
      headSha: pull.head.sha,
      baseRef: pull.base.ref,
      guidance,
      reviewDecision: pr?.reviewDecision ?? null,
      autoMerge: pr?.autoMergeRequest
        ? {
            enabledAt: pr.autoMergeRequest.enabledAt,
            mergeMethod: pr.autoMergeRequest.mergeMethod,
            enabledBy: pr.autoMergeRequest.enabledBy?.login ?? null,
          }
        : null,
      mergeQueue: pr?.mergeQueueEntry
        ? {
            position: pr.mergeQueueEntry.position,
            state: pr.mergeQueueEntry.state,
            estimatedTimeToMerge: pr.mergeQueueEntry.estimatedTimeToMerge,
            enqueuedAt: pr.mergeQueueEntry.enqueuedAt,
          }
        : null,
      linkedIssues: linked,
      codeowners: {
        path: codeowners?.path ?? null,
        owners,
        files: fileOwners.filter((entry) => entry.owners.length > 0),
        unownedCount: fileOwners.filter((entry) => entry.owners.length === 0).length,
      },
      reviews: reviewsSummary,
      protection: protection
        ? {
            requiredStatusChecks:
              protection.data.required_status_checks?.contexts ??
              protection.data.required_status_checks?.checks?.map((check) => check.context) ??
              [],
            strictStatusChecks: protection.data.required_status_checks?.strict ?? null,
            enforceAdmins: protection.data.enforce_admins?.enabled ?? null,
            dismissStaleReviews: requiredReviews?.dismiss_stale_reviews ?? null,
            requireLastPushApproval: requiredReviews?.require_last_push_approval ?? null,
          }
        : null,
    };
  }),

  githubUpdatePullRequestBranch: protectedProcedure
    .input(
      pullInput.extend({
        expectedHeadSha: z
          .string()
          .trim()
          .regex(/^[0-9a-f]{7,64}$/i)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.updateBranch(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            pull_number: input.number,
            expected_head_sha: input.expectedHeadSha,
          }),
        ),
      );
      return { message: data.message, url: data.url };
    }),

  githubSetPullRequestAutoMerge: protectedProcedure
    .input(
      pullInput.extend({
        enabled: z.boolean(),
        mergeMethod: z.enum(['MERGE', 'SQUASH', 'REBASE']).default('MERGE'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: pull } = await runGithub(() =>
        octokit.rest.pulls.get({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
        }),
      );
      if (input.enabled) {
        const data = await runGithub(() =>
          octokit.graphql<{
            enablePullRequestAutoMerge: {
              pullRequest: {
                autoMergeRequest: { enabledAt: string; mergeMethod: string } | null;
              };
            };
          }>(
            `mutation ($pullRequestId: ID!, $mergeMethod: PullRequestMergeMethod!, $expectedHeadOid: GitObjectID) {
              enablePullRequestAutoMerge(
                input: {
                  pullRequestId: $pullRequestId
                  mergeMethod: $mergeMethod
                  expectedHeadOid: $expectedHeadOid
                }
              ) {
                pullRequest {
                  autoMergeRequest { enabledAt mergeMethod }
                }
              }
            }`,
            {
              pullRequestId: pull.node_id,
              mergeMethod: input.mergeMethod,
              expectedHeadOid: pull.head.sha,
            },
          ),
        );
        const autoMerge = data.enablePullRequestAutoMerge.pullRequest.autoMergeRequest;
        return {
          enabled: autoMerge !== null,
          mergeMethod: autoMerge?.mergeMethod ?? null,
          enabledAt: autoMerge?.enabledAt ?? null,
        };
      }
      await runGithub(() =>
        octokit.graphql(
          `mutation ($pullRequestId: ID!) {
            disablePullRequestAutoMerge(input: { pullRequestId: $pullRequestId }) {
              pullRequest { id }
            }
          }`,
          { pullRequestId: pull.node_id },
        ),
      );
      return { enabled: false, mergeMethod: null, enabledAt: null };
    }),

  githubSetPullRequestMergeQueue: protectedProcedure
    .input(pullInput.extend({ enqueued: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: pull } = await runGithub(() =>
        octokit.rest.pulls.get({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
        }),
      );
      if (input.enqueued) {
        const data = await runGithub(() =>
          octokit.graphql<{
            enqueuePullRequest: {
              mergeQueueEntry: { position: number; state: string } | null;
            };
          }>(
            `mutation ($pullRequestId: ID!, $expectedHeadOid: GitObjectID) {
              enqueuePullRequest(
                input: { pullRequestId: $pullRequestId, expectedHeadOid: $expectedHeadOid }
              ) {
                mergeQueueEntry { position state }
              }
            }`,
            { pullRequestId: pull.node_id, expectedHeadOid: pull.head.sha },
          ),
        );
        const entry = data.enqueuePullRequest.mergeQueueEntry;
        return {
          enqueued: entry !== null,
          position: entry?.position ?? null,
          state: entry?.state ?? null,
        };
      }
      await runGithub(() =>
        octokit.graphql(
          `mutation ($id: ID!) {
            dequeuePullRequest(input: { id: $id }) {
              mergeQueueEntry { position state }
            }
          }`,
          { id: pull.node_id },
        ),
      );
      return { enqueued: false, position: null, state: null };
    }),

  githubCheckDetail: protectedProcedure
    .input(ownerRepoInput.extend({ checkRunId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const [{ data: check }, annotations] = await Promise.all([
        runGithub(() => octokit.rest.checks.get({ ...base, check_run_id: input.checkRunId })),
        runGithub(() =>
          octokit.paginate(octokit.rest.checks.listAnnotations, {
            ...base,
            check_run_id: input.checkRunId,
            per_page: 100,
          }),
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github check detail in github pr readiness',
            error,
            'optional remote data; the fallback renders without it',
          );
          return [];
        }),
      ]);
      const mapped = annotations.slice(0, 200).map((annotation) => ({
        path: annotation.path,
        startLine: annotation.start_line,
        endLine: annotation.end_line,
        annotationLevel: annotation.annotation_level,
        title: annotation.title,
        message: annotation.message,
        rawDetails: annotation.raw_details ? annotation.raw_details.slice(0, 4096) : null,
      }));
      return {
        id: check.id,
        name: check.name,
        status: check.status,
        conclusion: check.conclusion,
        startedAt: check.started_at,
        completedAt: check.completed_at,
        detailsUrl: check.details_url,
        appName: check.app?.name ?? null,
        headSha: check.head_sha,
        output: {
          title: check.output?.title ?? null,
          summary: check.output?.summary ? check.output.summary.slice(0, 65_536) : null,
          text: check.output?.text ? check.output.text.slice(0, 65_536) : null,
          annotationsCount: check.output?.annotations_count ?? mapped.length,
        },
        annotations: mapped,
        annotationSummary: summariseAnnotations(mapped),
        actionsRunId: actionsRunIdFromDetailsUrl(check.details_url),
      };
    }),

  githubRerunCheck: protectedProcedure
    .input(
      ownerRepoInput.extend({
        checkRunId: z.number().int().positive(),
        scope: z.enum(['check', 'workflow', 'failed-jobs']).default('check'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      if (input.scope === 'check') {
        await runGithub(() =>
          octokit.rest.checks.rerequestRun({ ...base, check_run_id: input.checkRunId }),
        );
        return { scope: input.scope, runId: null };
      }
      const { data: check } = await runGithub(() =>
        octokit.rest.checks.get({ ...base, check_run_id: input.checkRunId }),
      );
      const runId = actionsRunIdFromDetailsUrl(check.details_url);
      if (runId === null) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'This check is not an Actions workflow run, so only re-requesting the check itself is available.',
        });
      }
      if (input.scope === 'workflow') {
        await runGithub(() => octokit.rest.actions.reRunWorkflow({ ...base, run_id: runId }));
      } else {
        await runGithub(() =>
          octokit.rest.actions.reRunWorkflowFailedJobs({ ...base, run_id: runId }),
        );
      }
      return { scope: input.scope, runId };
    }),
};
