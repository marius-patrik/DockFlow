import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parseStashList } from '@dockflow/plugin-git/functions/git/parse-stash-list';
import { z } from 'zod';
import { remoteGit } from '../hosts/remote-git';
import { hostProcedure } from '../procedure';
import { gitForUser } from './git-for-user';
import { branchInput } from './git-inputs';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';
import { validateBranchName } from './validate-branch-name';

const stashIndexInput = z.number().int().min(0).max(999);

/** Run one git argv locally or on the active SSH host, return stdout. */
async function gitArgv(userId: string, args: string[]): Promise<string> {
  const remote = await remoteHost(userId);
  if (remote) return remoteGit(remote, args);
  const { git } = await gitForUser(userId);
  return runGit(() => git.raw(args));
}

export const gitStashMergeProcedures = {
  stashList: hostProcedure.query(async ({ ctx }) => {
    const output = await gitArgv(ctx.session.user.id, [
      'stash',
      'list',
      '--format=%gd%x00%gs',
    ]).catch((error: unknown) => {
      ignoreCaughtError(
        'stash list in stash merge procedures',
        error,
        'optional remote data; the fallback renders without it',
      );
      return '';
    });
    return { stashes: parseStashList(output) };
  }),

  stashPush: hostProcedure
    .input(
      z
        .object({
          message: z.string().trim().max(500).optional(),
          includeUntracked: z.boolean().optional(),
        })
        .optional(),
    )
    .mutation(async ({ ctx, input }) => {
      const args = ['stash', 'push'];
      if (input?.includeUntracked) args.push('--include-untracked');
      if (input?.message) args.push('-m', input.message);
      const output = (await gitArgv(ctx.session.user.id, args)).trim();
      return {
        stashed: !output.includes('No local changes to save'),
        output: output || 'Stashed',
      };
    }),

  stashPop: hostProcedure
    .input(z.object({ index: stashIndexInput.optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const args = ['stash', 'pop'];
      if (input?.index !== undefined) args.push(`stash@{${input.index}}`);
      const output = (await gitArgv(ctx.session.user.id, args)).trim();
      return { output: output || 'Stash popped' };
    }),

  stashApply: hostProcedure
    .input(z.object({ index: stashIndexInput.optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const args = ['stash', 'apply'];
      if (input?.index !== undefined) args.push(`stash@{${input.index}}`);
      const output = (await gitArgv(ctx.session.user.id, args)).trim();
      return { output: output || 'Stash applied' };
    }),

  stashDrop: hostProcedure
    .input(z.object({ index: stashIndexInput }))
    .mutation(async ({ ctx, input }) => {
      const output = (
        await gitArgv(ctx.session.user.id, ['stash', 'drop', `stash@{${input.index}}`])
      ).trim();
      return { output: output || 'Stash dropped' };
    }),

  /** Merge a branch into the current one; conflicts surface as errors. */
  merge: hostProcedure.input(z.object({ branch: branchInput })).mutation(async ({ ctx, input }) => {
    const branch = validateBranchName(input.branch);
    const output = (await gitArgv(ctx.session.user.id, ['merge', '--no-edit', branch])).trim();
    return { branch, output: output || `Merged ${branch}` };
  }),
};
