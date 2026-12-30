import { labelDiff } from '@dockflow/client/lib/label-diff';
import { DISCUSSION_REACTIONS } from '@dockflow/plugin-forge/functions/github-discussion';
import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * Discussion depth (slice 42): labels, reactions, upvotes, poll votes,
 * close/reopen/delete. Slice 45: comment/reply reactions + upvotes reuse
 * the subject-generic procedures; comment edit/delete added. GraphQL
 * only — discussions have no REST surface. Poll creation has no GraphQL
 * mutation, so polls are vote/display only.
 */
const nodeId = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_+/=-]+$/, 'Invalid GitHub node id');

export const githubDiscussionsProcedures = {
  /** Repository labels with ids, for the discussion label picker. */
  githubDiscussionLabelOptions: protectedProcedure
    .input(ownerRepoInput)
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      type Response = {
        repository: {
          labels: {
            nodes: Array<{ id: string; name: string; color: string } | null>;
          };
        } | null;
      };
      const data = await runGithub(() =>
        octokit.graphql<Response>(
          `query ($owner: String!, $repo: String!) {
            repository(owner: $owner, name: $repo) {
              labels(first: 100, orderBy: { field: NAME, direction: ASC }) {
                nodes { id name color }
              }
            }
          }`,
          { owner: input.owner, repo: input.repo },
        ),
      );
      return {
        items: (data.repository?.labels.nodes ?? [])
          .filter((label): label is NonNullable<typeof label> => label !== null)
          .map((label) => ({ id: label.id, name: label.name, color: label.color })),
      };
    }),

  githubSetDiscussionLabels: protectedProcedure
    .input(
      z.object({
        discussionId: nodeId,
        currentLabelIds: z.array(nodeId).max(100),
        labelIds: z.array(nodeId).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { add, remove } = labelDiff(input.currentLabelIds, input.labelIds);
      if (add.length > 0) {
        await runGithub(() =>
          octokit.graphql(
            `mutation ($input: AddLabelsToLabelableInput!) {
              addLabelsToLabelable(input: $input) { labelable { ... on Discussion { id } } }
            }`,
            { input: { labelableId: input.discussionId, labelIds: add } },
          ),
        );
      }
      if (remove.length > 0) {
        await runGithub(() =>
          octokit.graphql(
            `mutation ($input: RemoveLabelsFromLabelableInput!) {
              removeLabelsFromLabelable(input: $input) { labelable { ... on Discussion { id } } }
            }`,
            { input: { labelableId: input.discussionId, labelIds: remove } },
          ),
        );
      }
      return { ok: true, added: add.length, removed: remove.length };
    }),

  githubDiscussionReaction: protectedProcedure
    .input(
      z.object({
        subjectId: nodeId,
        content: z.enum(DISCUSSION_REACTIONS),
        add: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        input.add
          ? octokit.graphql(
              `mutation ($input: AddReactionInput!) {
                addReaction(input: $input) { reaction { content } }
              }`,
              { input: { subjectId: input.subjectId, content: input.content } },
            )
          : octokit.graphql(
              `mutation ($input: RemoveReactionInput!) {
                removeReaction(input: $input) { reaction { content } }
              }`,
              { input: { subjectId: input.subjectId, content: input.content } },
            ),
      );
      return { ok: true };
    }),

  githubDiscussionUpvote: protectedProcedure
    .input(z.object({ subjectId: nodeId, add: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        input.add
          ? octokit.graphql(
              `mutation ($input: AddUpvoteInput!) {
                addUpvote(input: $input) { subject { ... on Discussion { id upvoteCount } ... on DiscussionComment { id upvoteCount } } }
              }`,
              { input: { subjectId: input.subjectId } },
            )
          : octokit.graphql(
              `mutation ($input: RemoveUpvoteInput!) {
                removeUpvote(input: $input) { subject { ... on Discussion { id upvoteCount } ... on DiscussionComment { id upvoteCount } } }
              }`,
              { input: { subjectId: input.subjectId } },
            ),
      );
      return { ok: true };
    }),

  githubUpdateDiscussionComment: protectedProcedure
    .input(z.object({ commentId: nodeId, body: z.string().trim().min(1).max(65_536) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          `mutation ($input: UpdateDiscussionCommentInput!) {
            updateDiscussionComment(input: $input) { comment { id } }
          }`,
          { input: { commentId: input.commentId, body: input.body } },
        ),
      );
      return { ok: true };
    }),

  githubDeleteDiscussionComment: protectedProcedure
    .input(z.object({ commentId: nodeId }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          `mutation ($input: DeleteDiscussionCommentInput!) {
            deleteDiscussionComment(input: $input) { comment { id } }
          }`,
          { input: { id: input.commentId } },
        ),
      );
      return { ok: true };
    }),

  githubDiscussionPollVote: protectedProcedure
    .input(z.object({ pollOptionId: nodeId }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          `mutation ($input: AddDiscussionPollVoteInput!) {
            addDiscussionPollVote(input: $input) { pollOption { id totalVoteCount } }
          }`,
          { input: { pollOptionId: input.pollOptionId } },
        ),
      );
      return { ok: true };
    }),

  githubDiscussionState: protectedProcedure
    .input(
      z.object({
        discussionId: nodeId,
        action: z.enum(['close', 'reopen', 'delete']),
        reason: z.enum(['RESOLVED', 'OUTDATED', 'DUPLICATE']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.action === 'close') {
        await runGithub(() =>
          octokit.graphql(
            `mutation ($input: CloseDiscussionInput!) {
              closeDiscussion(input: $input) { discussion { id closed } }
            }`,
            {
              input: {
                discussionId: input.discussionId,
                ...(input.reason ? { reason: input.reason } : {}),
              },
            },
          ),
        );
      } else if (input.action === 'reopen') {
        await runGithub(() =>
          octokit.graphql(
            `mutation ($input: ReopenDiscussionInput!) {
              reopenDiscussion(input: $input) { discussion { id closed } }
            }`,
            { input: { discussionId: input.discussionId } },
          ),
        );
      } else {
        await runGithub(() =>
          octokit.graphql(
            `mutation ($input: DeleteDiscussionInput!) {
              deleteDiscussion(input: $input) { discussion { id } }
            }`,
            { input: { id: input.discussionId } },
          ),
        );
      }
      return { ok: true, action: input.action };
    }),
};
