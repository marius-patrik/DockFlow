import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { githubClient, runGithub } from '../github';
import { protectedProcedure } from '../procedure';
import { threadInput } from './thread-inputs';

export const pullRequestProcedures = {
  /** Edit PR title/body, close/reopen (issues endpoint covers state too). */
  githubUpdatePullRequest: protectedProcedure
    .input(
      threadInput.extend({
        title: z.string().trim().min(1).max(256).optional(),
        body: z.string().max(65_536).optional(),
        state: z.enum(['open', 'closed']).optional(),
        base: z.string().trim().min(1).max(255).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.update(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            pull_number: input.number,
            title: input.title,
            body: input.body,
            state: input.state,
            base: input.base,
          }),
        ),
      );
      return { number: data.number, state: data.state, title: data.title };
    }),

  /** Convert PR to draft / mark ready for review (GraphQL). */
  githubSetPullDraft: protectedProcedure
    .input(threadInput.extend({ draft: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: pull } = await runGithub(() =>
        octokit.rest.pulls.get({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
        }),
      );
      await runGithub(() =>
        octokit.graphql(
          input.draft
            ? 'mutation($id: ID!) { convertPullRequestToDraft(input: { pullRequestId: $id }) { pullRequest { id } } }'
            : 'mutation($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { pullRequest { id } } }',
          { id: pull.node_id },
        ),
      );
      return { draft: input.draft };
    }),

  /** Delete head branch after merge / restore a deleted head branch. */
  githubSetPullHeadBranch: protectedProcedure
    .input(threadInput.extend({ deleteBranch: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: pull } = await runGithub(() =>
        octokit.rest.pulls.get({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
        }),
      );
      const headOwner = pull.head.repo?.owner.login ?? input.owner;
      if (input.deleteBranch) {
        await runGithub(() =>
          octokit.rest.git.deleteRef({
            owner: headOwner,
            repo: pull.head.repo?.name ?? input.repo,
            ref: `heads/${pull.head.ref}`,
          }),
        );
        return { deleted: true, restored: false, branch: pull.head.ref };
      }
      await runGithub(() =>
        octokit.rest.git.createRef({
          owner: headOwner,
          repo: pull.head.repo?.name ?? input.repo,
          ref: `refs/heads/${pull.head.ref}`,
          sha: pull.head.sha,
        }),
      );
      return { deleted: false, restored: true, branch: pull.head.ref };
    }),
};
