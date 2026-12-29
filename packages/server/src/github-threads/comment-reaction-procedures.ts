import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from '../github';
import { protectedProcedure } from '../procedure';
import { mapReaction } from './map-reaction';
import { reactionInput, threadInput } from './thread-inputs';

export const commentReactionProcedures = {
  githubUpdateComment: protectedProcedure
    .input(
      ownerRepoInput.extend({
        commentId: z.number().int().positive(),
        body: z.string().trim().min(1).max(65_536),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.updateComment({
          owner: input.owner,
          repo: input.repo,
          comment_id: input.commentId,
          body: input.body,
        }),
      );
      return { id: data.id, body: data.body ?? '', updatedAt: data.updated_at };
    }),

  githubDeleteComment: protectedProcedure
    .input(ownerRepoInput.extend({ commentId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.issues.deleteComment({
          owner: input.owner,
          repo: input.repo,
          comment_id: input.commentId,
        }),
      );
      return { commentId: input.commentId, deleted: true };
    }),

  /** Reactions on an issue/PR body, or on one comment when commentId set. */
  githubReactions: protectedProcedure
    .input(threadInput.extend({ commentId: z.number().int().positive().optional() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        input.commentId
          ? octokit.paginate(octokit.rest.reactions.listForIssueComment, {
              owner: input.owner,
              repo: input.repo,
              comment_id: input.commentId,
              per_page: 100,
            })
          : octokit.paginate(octokit.rest.reactions.listForIssue, {
              owner: input.owner,
              repo: input.repo,
              issue_number: input.number,
              per_page: 100,
            }),
      );
      return { items: data.slice(0, 500).map(mapReaction) };
    }),

  githubSetReaction: protectedProcedure
    .input(
      threadInput.extend({
        commentId: z.number().int().positive().optional(),
        content: reactionInput,
        add: z.boolean(),
        /** Existing reaction id, required when removing. */
        reactionId: z.number().int().positive().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      if (input.add) {
        const { data } = await runGithub(() =>
          input.commentId
            ? octokit.rest.reactions.createForIssueComment({
                ...base,
                comment_id: input.commentId,
                content: input.content,
              })
            : octokit.rest.reactions.createForIssue({
                ...base,
                issue_number: input.number,
                content: input.content,
              }),
        );
        return { reaction: mapReaction(data), added: true };
      }
      if (!input.reactionId) return { reaction: null, added: false };
      await runGithub(() =>
        input.commentId
          ? octokit.rest.reactions.deleteForIssueComment({
              ...base,
              comment_id: input.commentId,
              reaction_id: input.reactionId as number,
            })
          : octokit.rest.reactions.deleteForIssue({
              ...base,
              issue_number: input.number,
              reaction_id: input.reactionId as number,
            }),
      );
      return { reaction: null, added: false };
    }),
};
