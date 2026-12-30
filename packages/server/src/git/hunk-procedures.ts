import { existsSync } from 'node:fs';
import path from 'node:path';
import { singleHunkPatch } from '@dockflow/client/lib/single-hunk-patch';
import { splitFileDiff } from '@dockflow/client/lib/split-file-diff';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { remoteGit } from '../hosts/remote-git';
import { hostProcedure } from '../procedure';
import { filterEnvFileDiffSections } from './filter-env-file-diff-sections';
import { gitForUser } from './git-for-user';
import { repoPathInput } from './git-inputs';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';
import { validateRepoPath } from './validate-repo-path';
import { workspaceRoot } from './workspace-root';

export const gitHunkProcedures = {
  hunks: hostProcedure
    .input(
      z.object({
        path: repoPathInput,
        staged: z.boolean().default(false),
        ignoreWhitespace: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const filePath = validateRepoPath(input.path);
        const args = [
          'diff',
          ...(input.ignoreWhitespace ? ['--ignore-all-space'] : []),
          ...(input.staged ? ['--cached'] : []),
          '--',
          filePath,
        ];
        const diff = filterEnvFileDiffSections(await remoteGit(remote, args));
        const { hunks } = splitFileDiff(diff);
        return {
          path: filePath,
          staged: input.staged,
          hunks: hunks.map((hunk, index) => ({
            index,
            header: hunk.header,
            additions: hunk.additions,
            deletions: hunk.deletions,
            lines: hunk.lines.slice(0, 400),
          })),
        };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const filePath = validateRepoPath(input.path, root);
      const args = [
        ...(input.ignoreWhitespace ? ['--ignore-all-space'] : []),
        ...(input.staged ? ['--cached'] : []),
        '--',
        filePath,
      ];
      const diff = filterEnvFileDiffSections(await runGit(() => git.diff(args)), root);
      const { hunks } = splitFileDiff(diff);
      return {
        path: filePath,
        staged: input.staged,
        hunks: hunks.map((hunk, index) => ({
          index,
          header: hunk.header,
          additions: hunk.additions,
          deletions: hunk.deletions,
          lines: hunk.lines.slice(0, 400),
        })),
      };
    }),

  /**
   * Per-hunk accept/reject. Accept stages exactly that hunk of the
   * working-tree diff; reject reverse-applies it out of the working
   * tree (unstaged) or out of index + working tree (staged). The patch
   * is re-derived server-side from the live diff — the client names
   * only {path, staged, hunkIndex}.
   */
  applyHunk: hostProcedure
    .input(
      z.object({
        path: repoPathInput,
        staged: z.boolean().default(false),
        hunkIndex: z.number().int().min(0).max(1000),
        action: z.enum(['accept', 'reject', 'unstage']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const filePath = validateRepoPath(input.path);
        const args = input.staged ? ['diff', '--cached', '--', filePath] : ['diff', '--', filePath];
        const diff = filterEnvFileDiffSections(await remoteGit(remote, args));
        const patch = singleHunkPatch(splitFileDiff(diff), input.hunkIndex);
        if (!patch)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Hunk no longer exists; refresh.' });
        if (input.action === 'accept' && !input.staged)
          await remoteGit(remote, ['apply', '--cached', '--unidiff-zero'], { stdin: patch });
        else if (input.action === 'reject' && !input.staged)
          await remoteGit(remote, ['apply', '--reverse', '--unidiff-zero'], { stdin: patch });
        else if (input.action === 'unstage' && input.staged)
          await remoteGit(remote, ['apply', '--cached', '--reverse', '--unidiff-zero'], {
            stdin: patch,
          });
        else if (input.action === 'reject' && input.staged) {
          await remoteGit(remote, ['apply', '--cached', '--reverse', '--unidiff-zero'], {
            stdin: patch,
          });
          await remoteGit(remote, ['apply', '--reverse', '--unidiff-zero'], { stdin: patch }).catch(
            (error: unknown) => {
              reportCaughtError('apply hunk in hunk procedures', error);
            },
          );
        }
        return { ok: true as const };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const filePath = validateRepoPath(input.path, root);
      const args = input.staged ? ['--cached', '--', filePath] : ['--', filePath];
      const diff = filterEnvFileDiffSections(await runGit(() => git.diff(args)), root);
      const patch = singleHunkPatch(splitFileDiff(diff), input.hunkIndex);
      if (!patch) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Hunk no longer exists; refresh.' });
      }
      const applyPatch = async (applyArgs: string[]) => {
        const { spawn } = await import('node:child_process');
        await new Promise<void>((resolve, reject) => {
          const bundled = path.join(workspaceRoot, 'node_modules', 'dugite', 'git', 'bin', 'git');
          const child = spawn(existsSync(bundled) ? bundled : 'git', ['apply', ...applyArgs], {
            cwd: root,
          });
          let stderr = '';
          child.stderr.on('data', (chunk: Buffer) => {
            stderr += chunk.toString();
          });
          child.on('error', reject);
          child.on('close', (code) =>
            code === 0 ? resolve() : reject(new Error(stderr.trim() || `git apply exited ${code}`)),
          );
          child.stdin.end(patch);
        });
      };
      await runGit(async () => {
        if (input.action === 'accept' && !input.staged) {
          await applyPatch(['--cached', '--unidiff-zero']);
        } else if (input.action === 'reject' && !input.staged) {
          await applyPatch(['--reverse', '--unidiff-zero']);
        } else if (input.action === 'unstage' && input.staged) {
          // Unstage only: index loses the hunk, working tree keeps it.
          await applyPatch(['--cached', '--reverse', '--unidiff-zero']);
        } else if (input.action === 'reject' && input.staged) {
          await applyPatch(['--cached', '--reverse', '--unidiff-zero']);
          await applyPatch(['--reverse', '--unidiff-zero']).catch((error: unknown) => {
            reportCaughtError('apply hunk in hunk procedures', error);
          });
        }
        // accept + staged: already accepted into the index; no-op.
      });
      return { ok: true as const };
    }),
};
