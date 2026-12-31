import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { githubCloneUrl } from '@dockflow/client/lib/github-clone-url';
import { TRPCError } from '@trpc/server';
import { CLONES_DIR } from '../active-repo';
import { activeHost } from '../hosts/active-host';
import { cloneRemoteRepo } from '../hosts/clone-remote-repo';
import { remoteRepoExists } from '../hosts/remote-repo-exists';
import { hostProcedure } from '../procedure';
import { resolveRepoRoot } from '../resolve-repo-root';
import { WORKSPACE_ROOT } from '../workspace-path';
import { writeActiveRepo } from '../write-active-repo';
import { assertOwnerRepo } from './assert-owner-repo';
import { ownerRepoInput } from './repos-inputs';
import { resolveGithubConnection } from './resolve-github-connection';

export const cloneProcedure = {
  /** Clone a GitHub repo into data/repos/<owner>/<repo> and activate it. */
  clone: hostProcedure.input(ownerRepoInput).mutation(async ({ ctx, input }) => {
    assertOwnerRepo(input.owner, input.repo);
    const fullName = `${input.owner}/${input.repo}`;
    const host = await activeHost(ctx.session.user.id);
    if (host.kind === 'ssh') {
      const remoteId = `remote-clone:${fullName}`;
      if (!(await remoteRepoExists(host, remoteId))) {
        try {
          await cloneRemoteRepo(host, input.owner, input.repo);
        } catch (error) {
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: `Clone failed for ${fullName} on ${host.name}: ${error instanceof Error ? error.message : 'unknown error'}`,
          });
        }
      }
      return writeActiveRepo(
        ctx.session.user.id,
        { id: remoteId, label: input.repo, fullName },
        String(host.id),
      );
    }
    const id = `clone:${fullName}`;
    const existing = await resolveRepoRoot(id);
    if (existing) {
      return writeActiveRepo(ctx.session.user.id, { id, label: input.repo, fullName });
    }
    const connection = await resolveGithubConnection(ctx.headers, ctx.session.user.id);
    const destination = path.join(CLONES_DIR, input.owner, input.repo);
    await mkdir(path.dirname(destination), { recursive: true });
    const bundled = path.join(WORKSPACE_ROOT, 'node_modules', 'dugite', 'git', 'bin', 'git');
    const gitBinary = existsSync(bundled) ? bundled : 'git';
    // Token reaches git through the environment only: askpass echoes it
    // for the password prompt, so it never appears in argv or the URL.
    const askpass = path.join(CLONES_DIR, '.askpass.sh');
    await writeFile(
      askpass,
      '#!/bin/sh\ncase "$1" in *sername*) echo x-access-token ;; *) echo "$DOCKFLOW_GH_TOKEN" ;; esac\n',
      { encoding: 'utf8', mode: 0o700 },
    );
    try {
      await new Promise<void>((resolve, reject) => {
        execFile(
          gitBinary,
          [
            'clone',
            '--',
            githubCloneUrl(connection?.hostname ?? 'github.com', input.owner, input.repo),
            destination,
          ],
          {
            timeout: 180_000,
            maxBuffer: 4 * 1024 * 1024,
            env: {
              ...process.env,
              GIT_TERMINAL_PROMPT: '0',
              GIT_ASKPASS: askpass,
              DOCKFLOW_GH_TOKEN: connection?.token ?? '',
            },
          },
          (error, _stdout, stderr) => {
            if (error) {
              const detail = stderr.trim().split('\n').slice(-3).join(' ');
              reject(new Error(detail || error.message));
            } else {
              resolve();
            }
          },
        );
      });
    } catch (error) {
      await rm(destination, { recursive: true, force: true });
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: `Clone failed for ${fullName}: ${error instanceof Error ? error.message : 'unknown error'}`,
      });
    }
    return writeActiveRepo(ctx.session.user.id, { id, label: input.repo, fullName });
  }),
};
