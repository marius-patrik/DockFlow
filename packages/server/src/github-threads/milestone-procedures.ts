import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from '../github';
import { protectedProcedure } from '../procedure';
import { mapMilestone } from './map-milestone';
import { threadInput } from './thread-inputs';

export const milestoneProcedures = {
  githubMilestones: protectedProcedure
    .input(ownerRepoInput.extend({ state: z.enum(['open', 'closed', 'all']).default('all') }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.paginate(octokit.rest.issues.listMilestones, {
          owner: input.owner,
          repo: input.repo,
          state: input.state,
          per_page: 100,
        }),
      );
      return { items: data.slice(0, 500).map(mapMilestone) };
    }),

  githubCreateMilestone: protectedProcedure
    .input(
      ownerRepoInput.extend({
        title: z.string().trim().min(1).max(255),
        description: z.string().max(65_536).default(''),
        dueOn: z.string().datetime().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.createMilestone(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            title: input.title,
            description: input.description || undefined,
            due_on: input.dueOn,
          }),
        ),
      );
      return mapMilestone(data);
    }),

  githubUpdateMilestone: protectedProcedure
    .input(
      ownerRepoInput.extend({
        milestoneNumber: z.number().int().positive(),
        title: z.string().trim().min(1).max(255).optional(),
        description: z.string().max(65_536).optional(),
        state: z.enum(['open', 'closed']).optional(),
        dueOn: z.string().datetime().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.updateMilestone(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            milestone_number: input.milestoneNumber,
            title: input.title,
            description: input.description,
            state: input.state,
            due_on: input.dueOn ?? undefined,
          }),
        ),
      );
      return mapMilestone(data);
    }),

  githubDeleteMilestone: protectedProcedure
    .input(ownerRepoInput.extend({ milestoneNumber: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.issues.deleteMilestone({
          owner: input.owner,
          repo: input.repo,
          milestone_number: input.milestoneNumber,
        }),
      );
      return { milestoneNumber: input.milestoneNumber, deleted: true };
    }),

  /** Assign (or clear, with null) the milestone of an issue or PR. */
  githubSetThreadMilestone: protectedProcedure
    .input(threadInput.extend({ milestoneNumber: z.number().int().positive().nullable() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.update({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          milestone: input.milestoneNumber,
        }),
      );
      return { milestone: data.milestone ? mapMilestone(data.milestone) : null };
    }),
};
