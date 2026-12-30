import { applySuggestionToContent } from '@dockflow/client/lib/apply-suggestion-to-content';
import { parseSuggestion } from '@dockflow/client/lib/parse-suggestion';
import {
  COPILOT_REVIEWER_LOGIN,
  REVIEW_COMMENT_REACTIONS,
} from '@dockflow/plugin-forge/functions/github-review-threads';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * PR review-thread depth (Repository slice 43): thread resolution
 * state via GraphQL (REST review comments carry no thread id),
 * unresolve, applying a suggested change as a commit on the PR head
 * branch, requesting a Copilot code review, and (slice 46) editing,
 * deleting and reacting to inline review comments. Auto-MCP like every
 * procedure; applying a suggestion writes to the user's PR branch
 * through their own GitHub connection, same gate as merge.
 */
const pullInput = ownerRepoInput.extend({ number: z.number().int().positive() });
const nodeId = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_+/=-]+$/, 'Invalid GitHub node id');

export const githubReviewThreadsProcedures = {
  githubUnresolveReviewThread: protectedProcedure
    .input(z.object({ threadId: nodeId }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          `mutation ($input: UnresolveReviewThreadInput!) {
            unresolveReviewThread(input: $input) { thread { id isResolved } }
          }`,
          { input: { threadId: input.threadId } },
        ),
      );
      return { ok: true };
    }),

  /** Request a Copilot code review (REST bot reviewer login). */
  githubRequestCopilotReview: protectedProcedure
    .input(pullInput)
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.requestReviewers({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
          reviewers: [COPILOT_REVIEWER_LOGIN],
        }),
      );
      return {
        requestedReviewers: (data.requested_reviewers ?? []).map((user) => user.login),
      };
    }),

  /**
   * Apply a review comment's ```suggestion block as a commit on the PR
   * head branch. The suggestion is re-derived server-side from the
   * comment, and the head must still be the commit the comment was
   * made on — a moved head refuses instead of rewriting wrong lines.
   */
  githubApplySuggestion: protectedProcedure
    .input(pullInput.extend({ commentId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const [{ data: comment }, { data: pull }] = await Promise.all([
        runGithub(() =>
          octokit.rest.pulls.getReviewComment({ ...base, comment_id: input.commentId }),
        ),
        runGithub(() => octokit.rest.pulls.get({ ...base, pull_number: input.number })),
      ]);
      const suggestion = parseSuggestion(comment.body ?? '');
      if (suggestion === null) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'This review comment has no suggested change to apply.',
        });
      }
      const endLine = comment.line ?? comment.original_line ?? null;
      const startLine = comment.start_line ?? comment.original_start_line ?? endLine;
      if (comment.side !== 'RIGHT' || startLine === null || endLine === null) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Suggestions on deleted (left-side) lines cannot be applied.',
        });
      }
      if (comment.commit_id !== pull.head.sha) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'The pull request head has moved since this suggestion was made; re-check the lines before applying.',
        });
      }
      const { data: file } = await runGithub(() =>
        octokit.rest.repos.getContent({ ...base, path: comment.path, ref: pull.head.sha }),
      );
      if (Array.isArray(file) || file.type !== 'file' || !('content' in file)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `${comment.path} is not a regular file on the pull request head.`,
        });
      }
      const content = Buffer.from(file.content, 'base64').toString('utf8');
      let updated: string;
      try {
        updated = applySuggestionToContent(content, startLine, endLine, suggestion);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Suggestion does not fit the file.',
        });
      }
      const author = comment.user?.login;
      const { data: commit } = await runGithub(() =>
        octokit.rest.repos.createOrUpdateFileContents({
          ...base,
          path: comment.path,
          branch: pull.head.ref,
          sha: file.sha,
          message: `Apply suggestion to ${comment.path}${author ? `\n\nSuggested by @${author} in review of #${input.number}.` : ''}`,
          content: Buffer.from(updated, 'utf8').toString('base64'),
        }),
      );
      return {
        commitSha: commit.commit.sha ?? null,
        commitUrl: commit.commit.html_url ?? null,
        path: comment.path,
      };
    }),

  /** Edit own inline review comment (GitHub enforces authorship). */
  githubUpdateReviewComment: protectedProcedure
    .input(
      ownerRepoInput.extend({
        commentId: z.number().int().positive(),
        body: z.string().trim().min(1).max(65_536),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.updateReviewComment({
          owner: input.owner,
          repo: input.repo,
          comment_id: input.commentId,
          body: input.body,
        }),
      );
      return { id: data.id, body: data.body ?? '', updatedAt: data.updated_at };
    }),

  /** Delete own inline review comment (GitHub enforces authorship). */
  githubDeleteReviewComment: protectedProcedure
    .input(ownerRepoInput.extend({ commentId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.pulls.deleteReviewComment({
          owner: input.owner,
          repo: input.repo,
          comment_id: input.commentId,
        }),
      );
      return { ok: true };
    }),

  /**
   * Add/remove the viewer's reaction on an inline review comment.
   * Removal lists the comment's reactions and deletes the viewer's
   * matching one; never-reacted removal is a plain no-op.
   */
  githubReviewCommentReaction: protectedProcedure
    .input(
      ownerRepoInput.extend({
        commentId: z.number().int().positive(),
        content: z.enum(REVIEW_COMMENT_REACTIONS),
        add: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, comment_id: input.commentId };
      if (input.add) {
        await runGithub(() =>
          octokit.rest.reactions.createForPullRequestReviewComment({
            ...base,
            content: input.content,
          }),
        );
        return { ok: true, added: true, removed: false };
      }
      const [{ data: viewer }, reactions] = await Promise.all([
        runGithub(() => octokit.rest.users.getAuthenticated()),
        runGithub(() =>
          octokit.paginate(octokit.rest.reactions.listForPullRequestReviewComment, {
            ...base,
            per_page: 100,
          }),
        ),
      ]);
      const mine = reactions.find(
        (reaction) =>
          reaction.content === input.content &&
          reaction.user?.login?.toLowerCase() === viewer.login.toLowerCase(),
      );
      if (!mine) return { ok: true, added: false, removed: false };
      await runGithub(() =>
        (
          octokit.rest.reactions as unknown as {
            deleteForPullRequestReviewComment: (
              params: Record<string, unknown>,
            ) => Promise<unknown>;
          }
        ).deleteForPullRequestReviewComment({
          ...base,
          reaction_id: mine.id,
        }),
      );
      return { ok: true, added: false, removed: true };
    }),
};
