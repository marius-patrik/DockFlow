import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from '../github';
import { protectedProcedure } from '../procedure';
import { mapLabel } from './map-label';
import { colorInput, labelNameInput, threadInput } from './thread-inputs';

export const labelProcedures = {
  /** All labels defined on the repository. */
  githubLabels: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.paginate(octokit.rest.issues.listLabelsForRepo, { ...input, per_page: 100 }),
    );
    return { items: data.slice(0, 500).map(mapLabel) };
  }),

  githubCreateLabel: protectedProcedure
    .input(
      ownerRepoInput.extend({
        name: labelNameInput,
        color: colorInput.default('888888'),
        description: z.string().max(100).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.createLabel(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            name: input.name,
            color: input.color,
            description: input.description || undefined,
          }),
        ),
      );
      return mapLabel(data);
    }),

  githubUpdateLabel: protectedProcedure
    .input(
      ownerRepoInput.extend({
        name: labelNameInput,
        newName: labelNameInput.optional(),
        color: colorInput.optional(),
        description: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.updateLabel(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            name: input.name,
            new_name: input.newName,
            color: input.color,
            description: input.description,
          }),
        ),
      );
      return mapLabel(data);
    }),

  githubDeleteLabel: protectedProcedure
    .input(ownerRepoInput.extend({ name: labelNameInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() => octokit.rest.issues.deleteLabel(input));
      return { name: input.name, deleted: true };
    }),

  /** Replace the label set on an issue or pull request. */
  githubSetThreadLabels: protectedProcedure
    .input(threadInput.extend({ labels: z.array(labelNameInput).max(50) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.setLabels({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          labels: [...new Set(input.labels)],
        }),
      );
      return { labels: data.map(mapLabel) };
    }),
};
