import { mapMinimizedState } from '@dockflow/client/lib/github-comment-minimize';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { compact } from './compact';
import { githubClient } from './github-client';
import { nodeIdInput, ownerRepoInput } from './github-inputs';
import type { GraphqlAuthor } from './github-mappers';
import { mapGraphqlAuthor } from './map-graphql-author';
import { runGithub } from './run-github';

export const githubDiscussionProcedures = {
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
};
