import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, runGithub } from '../github';
import { protectedProcedure } from '../procedure';
import { loginInput, threadInput } from './thread-inputs';

export const assigneeProcedures = {
  /** Users who can be assigned in this repository. */
  githubAssignableUsers: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.paginate(octokit.rest.issues.listAssignees, { ...input, per_page: 100 }),
    );
    return { items: data.slice(0, 500).map(mapUser).filter(Boolean) };
  }),

  githubSetAssignees: protectedProcedure
    .input(
      threadInput.extend({
        add: z.array(loginInput).max(10).default([]),
        remove: z.array(loginInput).max(10).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, issue_number: input.number };
      let assignees: Array<{ login: string; avatarUrl: string } | null> = [];
      if (input.add.length) {
        const { data } = await runGithub(() =>
          octokit.rest.issues.addAssignees({ ...base, assignees: input.add }),
        );
        assignees = (data.assignees ?? []).map(mapUser);
      }
      if (input.remove.length) {
        const { data } = await runGithub(() =>
          octokit.rest.issues.removeAssignees({ ...base, assignees: input.remove }),
        );
        assignees = (data.assignees ?? []).map(mapUser);
      }
      return { assignees: assignees.filter(Boolean) };
    }),
};
