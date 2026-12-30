import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { buildRebaseTodo } from '@dockflow/plugin-git/functions/git/build-rebase-todo';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { hostProcedure } from '../procedure';
import { gitForUser } from './git-for-user';
import { remoteHost } from './remote-host';
import { runGit } from './run-git';
import { workspaceRoot } from './workspace-root';

const stepInput = z.object({
  hash: z.string().regex(/^[0-9a-f]{7,64}$/i),
  action: z.enum(['pick', 'drop', 'squash', 'reword']),
  message: z.string().trim().min(1).max(5000).optional(),
});

/**
 * Interactive rebase over the last N commits (oldest-first steps from
 * the client): pick/drop/squash/reword via a generated todo file —
 * no editor ever opens (GIT_SEQUENCE_EDITOR copies the todo,
 * GIT_EDITOR=true accepts squash messages, reword is an exec amend).
 * Clean tree required; a conflict aborts the rebase and surfaces
 * guidance instead of leaving the repo mid-rebase. Local workspaces
 * only: the SSH host transport cannot set the editor environment.
 */
export const gitRebaseProcedures = {
  interactiveRebase: hostProcedure
    .input(z.object({ steps: z.array(stepInput).min(1).max(50) }))
    .mutation(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Interactive rebase runs in local workspaces; this workspace is on an SSH host.',
        });
      }
      const todo = buildRebaseTodo(input.steps);
      if (!todo) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'That rebase plan cannot run: keep at least one commit, do not squash the first kept commit, and give reword steps a message.',
        });
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const status = await runGit(() => git.status());
      if (!status.isClean()) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Commit or stash your changes before rebasing — the working tree must be clean.',
        });
      }
      const count = input.steps.length;
      const base = await runGit(() =>
        git.raw(['rev-parse', '--verify', `HEAD~${count}^{commit}`]),
      ).catch((error: unknown) => {
        ignoreCaughtError(
          'interactive rebase in rebase procedures',
          error,
          'missing base commit is reported to the caller',
        );
        return null;
      });
      if (!base) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `History is shorter than ${count} commits; rebase fewer commits.`,
        });
      }
      // The steps must be exactly HEAD~count..HEAD, oldest first.
      const actual = (await runGit(() => git.raw(['rev-list', '--reverse', `HEAD~${count}..HEAD`])))
        .trim()
        .split('\n')
        .filter(Boolean);
      const planned = input.steps.map((step) => step.hash.toLowerCase());
      const matches =
        actual.length === planned.length &&
        actual.every((hash, index) => hash.toLowerCase().startsWith(planned[index] ?? ''));
      if (!matches) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'History changed since the rebase dialog opened; reopen it and plan again.',
        });
      }
      const dir = await mkdtemp(path.join(tmpdir(), 'dockflow-rebase-'));
      const todoPath = path.join(dir, 'todo.txt');
      await writeFile(todoPath, todo, 'utf8');
      const bundled = path.join(workspaceRoot, 'node_modules', 'dugite', 'git', 'bin', 'git');
      const gitBin = existsSync(bundled) ? bundled : 'git';
      const run = (args: string[], env: NodeJS.ProcessEnv) =>
        new Promise<{ code: number; stderr: string }>((resolve) => {
          const child = spawn(gitBin, args, { cwd: root, env });
          let stderr = '';
          child.stderr.on('data', (chunk: Buffer) => {
            stderr += chunk.toString();
          });
          child.on('error', (error) => resolve({ code: 1, stderr: error.message }));
          child.on('close', (code) => resolve({ code: code ?? 1, stderr }));
        });
      try {
        const result = await run(
          ['rebase', '-i', `HEAD~${count}`],
          Object.fromEntries([
            ['PATH', process.env.PATH ?? ''],
            ['HOME', process.env.HOME ?? ''],
            ['GIT_SEQUENCE_EDITOR', `cp ${JSON.stringify(todoPath)}`],
            ['GIT_EDITOR', 'true'],
          ]),
        );
        if (result.code !== 0) {
          await run(
            ['rebase', '--abort'],
            Object.fromEntries([
              ['PATH', process.env.PATH ?? ''],
              ['HOME', process.env.HOME ?? ''],
            ]),
          );
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Rebase stopped and was aborted, history unchanged. ${result.stderr.trim().split('\n').slice(-3).join(' ')}`,
          });
        }
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
      const head = (await runGit(() => git.raw(['rev-parse', 'HEAD']))).trim();
      return { ok: true as const, head };
    }),
};
