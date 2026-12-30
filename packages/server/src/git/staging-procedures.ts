import path from 'node:path';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { z } from 'zod';
import { snapshotToTrash } from '../file-trash/snapshot-to-trash';
import { remoteGit } from '../hosts/remote-git';
import { hostProcedure } from '../procedure';
import { gitForUser } from './git-for-user';
import { pathsInput } from './git-inputs';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';
import { validateRepoPath } from './validate-repo-path';

export const gitStagingProcedures = {
  stage: hostProcedure.input(z.object({ paths: pathsInput })).mutation(async ({ ctx, input }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      await remoteGit(remote, ['add', '--', ...input.paths.map((e) => validateRepoPath(e))]);
      return { ok: true as const };
    }
    const { git, root } = await gitForUser(ctx.session.user.id);
    const paths = input.paths.map((entry) => validateRepoPath(entry, root));
    await runGit(() => git.add(paths));
    return { ok: true as const };
  }),

  unstage: hostProcedure.input(z.object({ paths: pathsInput })).mutation(async ({ ctx, input }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      await remoteGit(remote, ['reset', '--', ...input.paths.map((e) => validateRepoPath(e))]);
      return { ok: true as const };
    }
    const { git, root } = await gitForUser(ctx.session.user.id);
    const paths = input.paths.map((entry) => validateRepoPath(entry, root));
    await runGit(() => git.raw(['reset', '--', ...paths]));
    return { ok: true as const };
  }),

  /**
   * Discard changes: 'worktree' restores unstaged edits (staged copy
   * kept), 'staged' drops staged + worktree changes back to HEAD,
   * 'untracked' deletes untracked files (git clean). Destructive — the
   * client confirms first when general.confirmDestructive is on.
   * Local discards snapshot to the trash first (undoable, UX §12).
   */
  discard: hostProcedure
    .input(
      z.object({
        paths: pathsInput,
        mode: z.enum(['worktree', 'staged', 'untracked']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const paths = input.paths.map((e) => validateRepoPath(e));
        const args =
          input.mode === 'untracked'
            ? ['clean', '-f', '--', ...paths]
            : input.mode === 'staged'
              ? ['restore', '--staged', '--worktree', '--', ...paths]
              : ['restore', '--worktree', '--', ...paths];
        await remoteGit(remote, args);
        return { ok: true as const, trashIds: [] as string[] };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const paths = input.paths.map((entry) => validateRepoPath(entry, root));
      // UX §12: snapshot every path into the trash before destroying
      // its current contents, so discard is undoable. A path that no
      // longer exists has nothing to lose and is skipped.
      const trashIds: string[] = [];
      for (const rel of paths) {
        const meta = await snapshotToTrash({
          userId: ctx.session.user.id,
          absPath: path.join(root, rel),
          originalPath: rel,
          repoRoot: root,
          origin: 'git-discard',
        }).catch((error: unknown) => {
          reportCaughtError('discard in staging procedures', error);
          return null;
        });
        if (meta) trashIds.push(meta.id);
      }
      if (input.mode === 'untracked') {
        await runGit(() => git.raw(['clean', '-f', '--', ...paths]));
      } else if (input.mode === 'staged') {
        await runGit(() => git.raw(['restore', '--staged', '--worktree', '--', ...paths]));
      } else {
        await runGit(() => git.raw(['restore', '--worktree', '--', ...paths]));
      }
      return { ok: true as const, trashIds };
    }),

  commit: hostProcedure
    .input(z.object({ message: z.string().trim().min(1).max(5000) }))
    .mutation(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        await remoteGit(remote, ['commit', '-m', input.message]);
        const hash = (await remoteGit(remote, ['rev-parse', 'HEAD'])).trim();
        return { hash, summary: input.message.split('\n')[0] ?? input.message };
      }
      const { git } = await gitForUser(ctx.session.user.id);
      const result = await runGit(() => git.commit(input.message));
      return { hash: result.commit, summary: input.message.split('\n')[0] ?? input.message };
    }),

  /** Amend HEAD: staged changes fold in; message replaces when given. */
  amendCommit: hostProcedure
    .input(z.object({ message: z.string().trim().min(1).max(5000).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const args = [
        'commit',
        '--amend',
        ...(input?.message ? ['-m', input.message] : ['--no-edit']),
      ];
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        await remoteGit(remote, args);
        const hash = (await remoteGit(remote, ['rev-parse', 'HEAD'])).trim();
        return { hash };
      }
      const { git } = await gitForUser(ctx.session.user.id);
      await runGit(() => git.raw(args));
      const hash = (await runGit(() => git.raw(['rev-parse', 'HEAD']))).trim();
      return { hash };
    }),

  /**
   * Undo the last commit (soft reset): its changes return to the
   * index, nothing is lost. Refuses a root commit and a merge HEAD.
   */
  undoCommit: hostProcedure.mutation(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    const argv = async (args: string[]): Promise<string> => {
      if (remote) return remoteGit(remote, args);
      const { git } = await gitForUser(ctx.session.user.id);
      return runGit(() => git.raw(args));
    };
    const parents = (await argv(['rev-list', '--parents', '-n', '1', 'HEAD'])).trim().split(' ');
    if (parents.length < 2) throw new Error('The first commit cannot be undone this way.');
    if (parents.length > 2) throw new Error('A merge commit cannot be undone this way.');
    const subject = (await argv(['log', '-1', '--format=%s'])).trim();
    await argv(['reset', '--soft', 'HEAD~1']);
    return { subject };
  }),
};
