import { fetchReviewThreadState } from '@dockflow/client/lib/fetch-review-thread-state';
import { normalizeReviewCommentReactions } from '@dockflow/client/lib/normalize-review-comment-reactions';
import { parseSuggestion } from '@dockflow/client/lib/parse-suggestion';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { NOT_MINIMIZED } from '@dockflow/plugin-forge/functions/github-comment-minimize';
import { z } from 'zod';
import { fetchCommentMinimizedStates } from '../github-minimized-states';
import { protectedProcedure } from '../procedure';
import { githubClient } from './github-client';
import {
  bodyInput,
  nodeIdInput,
  ownerInput,
  pullNumberInput,
  reviewEventInput,
  teamSlugInput,
} from './github-inputs';
import { mapUser } from './map-user';
import { runGithub } from './run-github';

export const githubReviewProcedures = {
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
        .catch((error: unknown) => {
          ignoreCaughtError(
            'github review comments in review procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        }),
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
};
