import { TRPCError } from '@trpc/server';
import { parseBlamePorcelain } from '@/lib/git-blame/parse-blame-porcelain';
import { z } from 'zod';
import { remoteGit, remoteGitBranches, remoteGitLog, remoteGitStatus } from '../hosts/remote-git';
import { hostProcedure } from '../procedure';
import { isEnvFile, isInternalWorkspacePath } from '../workspace-path';
import { filterEnvFileDiffSections } from './filter-env-file-diff-sections';
import { gitForUser } from './git-for-user';
import { repoPathInput } from './git-inputs';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';
import { validateGitRef } from './validate-git-ref';
import { validateRepoPath } from './validate-repo-path';

export const gitInspectionProcedures = {
  status: hostProcedure.query(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      return remoteGitStatus(remote);
    }
    const { git, root } = await gitForUser(ctx.session.user.id);
    const status = await runGit(() => git.status());
    const staged: Array<{ path: string; status: string }> = [];
    const unstaged: Array<{ path: string; status: string }> = [];
    const untracked: string[] = [];
    for (const file of status.files) {
      if (isEnvFile(file.path) || isInternalWorkspacePath(file.path, root)) continue;
      if (file.index === '?' && file.working_dir === '?') {
        untracked.push(file.path);
        continue;
      }
      if (file.index !== ' ' && file.index !== '?') {
        staged.push({ path: file.path, status: file.index });
      }
      if (file.working_dir !== ' ' && file.working_dir !== '?') {
        unstaged.push({ path: file.path, status: file.working_dir });
      }
    }
    return {
      branch: status.current ?? 'HEAD',
      upstream: status.tracking ?? null,
      ahead: status.ahead,
      behind: status.behind,
      staged,
      unstaged,
      untracked,
    };
  }),

  log: hostProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(500).optional(),
          path: repoPathInput.optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        return { commits: await remoteGitLog(remote, [`--max-count=${input?.limit ?? 50}`]) };
      }
      const { git } = await gitForUser(ctx.session.user.id);
      const log = await runGit(() =>
        git.log({ maxCount: input?.limit ?? 50, ...(input?.path ? { file: input.path } : {}) }),
      );
      return {
        commits: log.all.map((commit) => ({
          hash: commit.hash,
          shortHash: commit.hash.slice(0, 7),
          author: commit.author_name,
          date: commit.date,
          message: commit.message,
        })),
      };
    }),

  branches: hostProcedure.query(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      return remoteGitBranches(remote);
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const summary = await runGit(() => git.branch(['-a']));
    const branches = summary.all
      .filter((name) => !name.includes(' -> '))
      .map((name) => {
        const remote = name.startsWith('remotes/');
        return {
          name: remote ? name.slice('remotes/'.length) : name,
          current: !remote && name === summary.current,
          remote,
        };
      });
    return { current: summary.current, branches };
  }),

  diff: hostProcedure
    .input(z.object({ path: repoPathInput.optional(), staged: z.boolean().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const args: string[] = ['diff'];
        if (input?.staged) args.push('--cached');
        if (input?.path) args.push('--', validateRepoPath(input.path));
        return { diff: filterEnvFileDiffSections(await remoteGit(remote, args)) };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const args: string[] = [];
      if (input?.staged) args.push('--cached');
      if (input?.path) args.push('--', validateRepoPath(input.path, root));
      const diff = await runGit(() => git.diff(args));
      return { diff: filterEnvFileDiffSections(diff, root) };
    }),

  show: hostProcedure
    .input(z.object({ path: repoPathInput, ref: z.string().trim().min(1).max(255).optional() }))
    .query(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const filePath = validateRepoPath(input.path);
        const ref = validateGitRef(input.ref ?? 'HEAD');
        const spec = ref === 'index' ? `:${filePath}` : `${ref}:${filePath}`;
        const content = await remoteGit(remote, ['show', spec]).catch(() => '');
        return { path: filePath, ref, content };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const filePath = validateRepoPath(input.path, root);
      const ref = validateGitRef(input.ref ?? 'HEAD');
      if (ref !== 'index') {
        await runGit(() => git.raw(['rev-parse', '--verify', `${ref}^{commit}`])).catch(() => {
          throw new TRPCError({ code: 'BAD_REQUEST', message: `Unknown git ref: ${ref}` });
        });
      }
      const spec = ref === 'index' ? `:${filePath}` : `${ref}:${filePath}`;
      let content = '';
      try {
        content = await git.raw(['show', spec]);
      } catch {
        // File does not exist at this ref (e.g. newly added): empty original.
        content = '';
      }
      return { path: filePath, ref, content };
    }),

  blame: hostProcedure.input(z.object({ path: repoPathInput })).query(async ({ ctx, input }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const filePath = validateRepoPath(input.path);
      if (isEnvFile(filePath)) return { lines: [] };
      const out = await remoteGit(remote, ['blame', '--porcelain', '--', filePath]).catch(() => '');
      return { lines: parseBlamePorcelain(out) };
    }
    const { git, root } = await gitForUser(ctx.session.user.id);
    const filePath = validateRepoPath(input.path, root);
    if (isEnvFile(filePath) || isInternalWorkspacePath(filePath, root)) return { lines: [] };
    let out = '';
    try {
      out = await git.raw(['blame', '--porcelain', '--', filePath]);
    } catch {
      // Untracked or uncommitted file: no blame to show.
      out = '';
    }
    return { lines: parseBlamePorcelain(out) };
  }),
};
