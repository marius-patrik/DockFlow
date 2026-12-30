import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { remoteGit } from '../hosts/remote-git';
import { remoteGitLog } from '../hosts/remote-git-log';
import { remoteGitStatus } from '../hosts/remote-git-status';
import { hostProcedure } from '../procedure';
import { filterEnvFileDiffSections } from './filter-env-file-diff-sections';
import { gitForUser } from './git-for-user';
import { branchInput } from './git-inputs';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';
import { validateBranchName } from './validate-branch-name';

export const gitBranchProcedures = {
  checkout: hostProcedure
    .input(z.object({ branch: branchInput }))
    .mutation(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const branch = validateBranchName(input.branch);
        await remoteGit(remote, ['checkout', branch]);
        return { branch };
      }
      const { git } = await gitForUser(ctx.session.user.id);
      const branch = validateBranchName(input.branch);
      await runGit(() => git.checkout(branch));
      return { branch };
    }),

  createBranch: hostProcedure
    .input(z.object({ name: branchInput, from: branchInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const name = validateBranchName(input.name);
        await remoteGit(
          remote,
          input.from
            ? ['checkout', '-b', name, validateBranchName(input.from)]
            : ['checkout', '-b', name],
        );
        return { branch: name };
      }
      const { git } = await gitForUser(ctx.session.user.id);
      const name = validateBranchName(input.name);
      if (input.from) {
        const from = validateBranchName(input.from);
        await runGit(() => git.raw(['checkout', '-b', name, from]));
      } else {
        await runGit(() => git.checkoutLocalBranch(name));
      }
      return { branch: name };
    }),

  /** Delete a local branch; refuses the current branch, -d unless force. */
  deleteBranch: hostProcedure
    .input(z.object({ branch: branchInput, force: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      const branch = validateBranchName(input.branch);
      const remote = await remoteHost(ctx.session.user.id);
      const args = ['branch', input.force ? '-D' : '-d', branch];
      if (remote) {
        const status = await remoteGitStatus(remote);
        if (status.branch === branch)
          throw new Error('Cannot delete the current branch; switch branches first.');
        const output = (await remoteGit(remote, args)).trim();
        return { branch, output: output || `Deleted ${branch}` };
      }
      const { git } = await gitForUser(ctx.session.user.id);
      const status = await runGit(() => git.status());
      if (status.current === branch)
        throw new Error('Cannot delete the current branch; switch branches first.');
      const output = (await runGit(() => git.raw(args))).trim();
      return { branch, output: output || `Deleted ${branch}` };
    }),

  /** Push the current (or named) branch, setting upstream when absent. */
  pushBranch: hostProcedure
    .input(z.object({ branch: branchInput.optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const status = await remoteGitStatus(remote);
        const branch = validateBranchName(input?.branch ?? status.branch);
        await remoteGit(
          remote,
          status.upstream ? ['push', 'origin', branch] : ['push', '-u', 'origin', branch],
        );
        return { branch, upstream: `origin/${branch}` };
      }
      const { git } = await gitForUser(ctx.session.user.id);
      const status = await runGit(() => git.status());
      const branch = validateBranchName(input?.branch ?? status.current ?? '');
      const args = status.tracking ? ['push', 'origin', branch] : ['push', '-u', 'origin', branch];
      await runGit(() => git.raw(args));
      return { branch, upstream: `origin/${branch}` };
    }),

  /** Commits on HEAD not on base — create-PR prefill + branch diff. */
  branchCommits: hostProcedure
    .input(z.object({ base: branchInput }))
    .query(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const base = validateBranchName(input.base);
        const commits = await remoteGitLog(remote, [`${base}..HEAD`, '--max-count=100']);
        const diff = filterEnvFileDiffSections(
          await remoteGit(remote, ['diff', `${base}...HEAD`]).catch((error: unknown) => {
            ignoreCaughtError(
              'branch commits in branch procedures',
              error,
              'optional remote data; the fallback renders without it',
            );
            return '';
          }),
        );
        return { commits, diff, filesChanged: (diff.match(/^diff --git /gm) ?? []).length };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const base = validateBranchName(input.base);
      const log = await runGit(() => git.log({ from: base, to: 'HEAD', maxCount: 100 })).catch(
        () => ({
          all: [] as Array<{ hash: string; message: string; author_name: string; date: string }>,
        }),
      );
      const diff = filterEnvFileDiffSections(
        await runGit(() => git.diff([`${base}...HEAD`])).catch((error: unknown) => {
          ignoreCaughtError(
            'branch commits in branch procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return '';
        }),
        root,
      );
      return {
        commits: log.all.map((commit) => ({
          hash: commit.hash,
          shortHash: commit.hash.slice(0, 7),
          author: commit.author_name,
          date: commit.date,
          message: commit.message,
        })),
        diff,
        filesChanged: (diff.match(/^diff --git /gm) ?? []).length,
      };
    }),
};
