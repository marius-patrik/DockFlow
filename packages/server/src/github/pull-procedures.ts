import { NOT_MINIMIZED } from '@dockflow/client/lib/github-comment-minimize';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { summariseChecks } from '@dockflow/client/lib/summarise-checks';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { z } from 'zod';
import { fetchCommentMinimizedStates } from '../github-minimized-states';
import { protectedProcedure } from '../procedure';
import { githubClient } from './github-client';
import { bodyInput, ownerRepoInput, pageInput } from './github-inputs';
import { mapLabels } from './map-labels';
import { mapUser } from './map-user';
import { runGithub } from './run-github';
import { tryGithubClient } from './try-github-client';

export const githubPullProcedures = {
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
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github pull request in pull procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        }),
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
        ).catch((error: unknown) => {
          reportCaughtError('github create pull request in pull procedures', error);
        });
      }
      if (input.reviewers.length > 0) {
        await runGithub(() =>
          octokit.rest.pulls.requestReviewers({
            owner: input.owner,
            repo: input.repo,
            pull_number: data.number,
            reviewers: input.reviewers,
          }),
        ).catch((error: unknown) => {
          reportCaughtError('github create pull request in pull procedures', error);
        });
      }
      return { number: data.number, url: data.html_url, dryRun: false as const };
    }),

  /** PR state for the current branch — Source Control branch card. */

  githubBranchPullRequest: protectedProcedure
    .input(ownerRepoInput.extend({ branch: z.string().trim().min(1).max(255) }))
    .query(async ({ ctx, input }) => {
      // Ambient card + 60s poll: not-connected answers typed
      // unavailable, never a 412 per poll (tryGithubClient).
      const { octokit, unavailable } = await tryGithubClient(ctx.headers, ctx.session.user.id);
      if (!octokit) return { unavailable, pullRequest: null };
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
      if (!pull) return { unavailable: null, pullRequest: null };
      const [checks, reviews] = await Promise.all([
        runGithub(() =>
          octokit.rest.checks.listForRef({ ...base, ref: pull.head.sha, per_page: 100 }),
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github branch pull request in pull procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        }),
        runGithub(() =>
          octokit.rest.pulls.listReviews({ ...base, pull_number: pull.number, per_page: 100 }),
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github branch pull request in pull procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        }),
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
        unavailable: null,
        pullRequest: {
          number: pull.number,
          title: pull.title,
          state: pull.state,
          draft: pull.draft ?? false,
          url: pull.html_url,
          baseRef: pull.base.ref,
          checks: summariseChecks(checkRuns),
          checkRuns,
          reviewDecision,
        },
      };
    }),

  /** Create-PR dialog metadata: default branch, labels, collaborators. */

  githubRepoMeta: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    // Mounts with the Source Control card: same typed-unavailable
    // contract as githubBranchPullRequest above.
    const { octokit, unavailable } = await tryGithubClient(ctx.headers, ctx.session.user.id);
    if (!octokit) {
      return { unavailable, defaultBranch: null, labels: [], collaborators: [] };
    }
    const base = { owner: input.owner, repo: input.repo };
    const [{ data: repo }, labels, collaborators] = await Promise.all([
      runGithub(() => octokit.rest.repos.get(base)),
      runGithub(() => octokit.rest.issues.listLabelsForRepo({ ...base, per_page: 100 })).catch(
        (error: unknown) => {
          ignoreCaughtError(
            'github repo meta in pull procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        },
      ),
      runGithub(() => octokit.rest.repos.listCollaborators({ ...base, per_page: 100 })).catch(
        (error: unknown) => {
          ignoreCaughtError(
            'github repo meta in pull procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        },
      ),
    ]);
    return {
      unavailable: null,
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
};
