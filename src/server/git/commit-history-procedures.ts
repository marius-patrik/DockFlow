import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { remoteGit } from '../hosts/remote-git';
import { hostProcedure } from '../procedure';
import { gitForUser } from './git-for-user';
import { branchInput } from './git-inputs';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';
import { validateBranchName } from './validate-branch-name';

/** Run one git argv locally or on the active SSH host, return stdout. */
async function gitArgv(userId: string, args: string[]): Promise<string> {
  const remote = await remoteHost(userId);
  if (remote) return remoteGit(remote, args);
  const { git } = await gitForUser(userId);
  return runGit(() => git.raw(args));
}

async function headSubject(userId: string): Promise<string> {
  const subject = (await gitArgv(userId, ['log', '-1', '--format=%s']).catch(() => '')).trim();
  if (!subject) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'No commit yet — make the first commit before amending or undoing.',
    });
  }
  return subject;
}

export const gitCommitHistoryProcedures = {
  /**
   * Amend HEAD with whatever is staged; a non-empty message replaces
   * the commit message, an empty one keeps it.
   */
  amendCommit: hostProcedure
    .input(z.object({ message: z.string().trim().max(5000).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      await headSubject(userId);
      const args = ['commit', '--amend'];
      if (input?.message) args.push('-m', input.message);
      else args.push('--no-edit');
      await gitArgv(userId, args);
      const hash = (await gitArgv(userId, ['rev-parse', 'HEAD'])).trim();
      return { hash, summary: await headSubject(userId) };
    }),

  /**
   * Undo the last commit, keeping its changes staged
   * (`reset --soft HEAD~1`). The root commit has no parent to reset
   * to, so it is refused with the reason instead of failing in git.
   */
  undoCommit: hostProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const summary = await headSubject(userId);
    const parent = await gitArgv(userId, ['rev-parse', '--verify', 'HEAD~1']).catch(() => '');
    if (!parent.trim()) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'This is the first commit — it has no parent to undo to. Amend it instead.',
      });
    }
    await gitArgv(userId, ['reset', '--soft', 'HEAD~1']);
    return { summary };
  }),

  /**
   * Delete a local branch. Safe delete (`-d`) refuses unmerged
   * branches; force (`-D`) is the explicit second step. The current
   * branch is refused here with guidance, not by git's raw error.
   */
  deleteBranch: hostProcedure
    .input(z.object({ branch: branchInput, force: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const branch = validateBranchName(input.branch);
      const current = (await gitArgv(userId, ['branch', '--show-current'])).trim();
      if (branch === current) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Cannot delete ${branch} while it is checked out — switch branches first.`,
        });
      }
      await gitArgv(userId, ['branch', input.force ? '-D' : '-d', branch]);
      return { branch, force: input.force };
    }),
};
