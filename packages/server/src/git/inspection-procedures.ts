import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parseBlamePorcelain } from '@dockflow/plugin-git/functions/git-blame/parse-blame-porcelain';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { remoteGit } from '../hosts/remote-git';
import { remoteGitBranches } from '../hosts/remote-git-branches';
import { remoteGitLog } from '../hosts/remote-git-log';
import { remoteGitStatus } from '../hosts/remote-git-status';
import { hostProcedure } from '../procedure';
import { isEnvFile, isInternalWorkspacePath } from '../workspace-path';
import { filterEnvFileDiffSections } from './filter-env-file-diff-sections';
import { gitForUser } from './git-for-user';
import { repoPathInput } from './git-inputs';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';
import { validateGitRef } from './validate-git-ref';
import { validateRepoPath } from './validate-repo-path';
import { workspaceRoot } from './workspace-root';

export const gitInspectionProcedures = {
  status: hostProcedure.query(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      return remoteGitStatus(remote);
    }
    const { git, root } = await gitForUser(ctx.session.user.id);
    // A non-git workspace folder is an expected state (repo selector
    // lists plain folders), not an error: status elements poll this
    // on every mount, so a 400 here is console spam. Empty + isRepo.
    if (!(await git.checkIsRepo().catch(() => false))) {
      return {
        isRepo: false,
        branch: '',
        upstream: null,
        ahead: 0,
        behind: 0,
        staged: [],
        unstaged: [],
        untracked: [],
      };
    }
    // --untracked-files=all lists untracked files individually, but
    // a nested git repo still surfaces as one directory entry
    // (.e2e-fixture): git never recurses into it. Directory entries
    // are not diffable files, so they are filtered below.
    const status = await runGit(() => git.status(['--untracked-files=all']));
    const staged: Array<{ path: string; status: string }> = [];
    const unstaged: Array<{ path: string; status: string }> = [];
    const untracked: string[] = [];
    for (const file of status.files) {
      if (isEnvFile(file.path) || isInternalWorkspacePath(file.path, root)) continue;
      if (file.index === '?' && file.working_dir === '?') {
        // Nested-repo directory entry: opening it as a diff reads a
        // directory and errors. Only files belong in untracked.
        let isDirectory = file.path.endsWith('/');
        if (!isDirectory) {
          try {
            isDirectory = statSync(path.join(root, file.path)).isDirectory();
          } catch {
            isDirectory = false;
          }
        }
        if (!isDirectory) untracked.push(file.path);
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
      isRepo: true,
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
      const args = [
        'log',
        `--max-count=${input?.limit ?? 50}`,
        '--format=%H%x00%P%x00%an%x00%aI%x00%s%x1e',
        ...(input?.path ? ['--', input.path] : []),
      ];
      const out = await runGit(() => git.raw(args)).catch((error: unknown) => {
        ignoreCaughtError(
          'log in inspection procedures',
          error,
          'optional remote data; the fallback renders without it',
        );
        return '';
      });
      return {
        commits: out
          .split('\x1e')
          .map((record) => record.trim())
          .filter(Boolean)
          .map((record) => {
            const [hash, parents, author, date, ...message] = record.split('\0');
            return {
              hash: hash ?? '',
              shortHash: (hash ?? '').slice(0, 7),
              parents: parents ? parents.split(' ').filter(Boolean) : [],
              author: author ?? '',
              date: date ?? '',
              message: message.join('\0'),
            };
          }),
      };
    }),

  branches: hostProcedure.query(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      return remoteGitBranches(remote);
    }
    const { git } = await gitForUser(ctx.session.user.id);
    if (
      !(await git.checkIsRepo().catch((error: unknown) => {
        ignoreCaughtError(
          'branches in inspection procedures',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return false;
      }))
    ) {
      return { isRepo: false, current: '', branches: [] };
    }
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
    return { isRepo: true, current: summary.current, branches };
  }),

  diff: hostProcedure
    .input(
      z
        .object({
          path: repoPathInput.optional(),
          staged: z.boolean().optional(),
          ignoreWhitespace: z.boolean().optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const args: string[] = ['diff'];
        if (input?.ignoreWhitespace) args.push('--ignore-all-space');
        if (input?.staged) args.push('--cached');
        if (input?.path) args.push('--', validateRepoPath(input.path));
        return { diff: filterEnvFileDiffSections(await remoteGit(remote, args)) };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const args: string[] = [];
      if (input?.ignoreWhitespace) args.push('--ignore-all-space');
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
        const content = await remoteGit(remote, ['show', spec]).catch((error: unknown) => {
          ignoreCaughtError(
            'show in inspection procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return '';
        });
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
      const out = await remoteGit(remote, ['blame', '--porcelain', '--', filePath]).catch(
        (error: unknown) => {
          ignoreCaughtError(
            'blame in inspection procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return '';
        },
      );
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

  /**
   * Image bytes at a ref (HEAD/index/worktree) as a data URL for the
   * image diff; null when absent, not an image, over the 8 MB cap,
   * or on an SSH host (text transport). Env files never served.
   */
  imageAt: hostProcedure
    .input(
      z.object({
        path: repoPathInput,
        ref: z.enum(['HEAD', 'index', 'worktree']),
      }),
    )
    .query(async ({ ctx, input }) => {
      const mime: Record<string, string> = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        webp: 'image/webp',
        bmp: 'image/bmp',
        avif: 'image/avif',
        svg: 'image/svg+xml',
        ico: 'image/x-icon',
      };
      const ext = input.path.split('.').pop()?.toLowerCase() ?? '';
      const type = mime[ext];
      if (!type || isEnvFile(input.path)) return { dataUrl: null };
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) return { dataUrl: null };
      const { root } = await gitForUser(ctx.session.user.id);
      const filePath = validateRepoPath(input.path, root);
      const cap = 8 * 1024 * 1024;
      let bytes: Buffer | null = null;
      if (input.ref === 'worktree') {
        bytes = await readFile(path.join(root, filePath)).catch((error: unknown) => {
          ignoreCaughtError(
            'image at in inspection procedures',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
          return null;
        });
      } else {
        const spec = input.ref === 'index' ? `:${filePath}` : `HEAD:${filePath}`;
        const bundled = path.join(workspaceRoot, 'node_modules', 'dugite', 'git', 'bin', 'git');
        bytes = await new Promise<Buffer | null>((resolve) => {
          const child = spawn(existsSync(bundled) ? bundled : 'git', ['show', spec], {
            cwd: root,
          });
          const chunks: Buffer[] = [];
          let total = 0;
          child.stdout.on('data', (chunk: Buffer) => {
            total += chunk.length;
            if (total <= cap) chunks.push(chunk);
          });
          child.on('error', () => resolve(null));
          child.on('close', (code) =>
            resolve(code === 0 && total <= cap ? Buffer.concat(chunks) : null),
          );
        });
      }
      if (!bytes || bytes.length > cap) return { dataUrl: null };
      return { dataUrl: `data:${type};base64,${bytes.toString('base64')}` };
    }),
};
