import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { Octokit } from 'octokit';
import { z } from 'zod';
import { githubApiBaseUrl, githubCloneUrl } from '../lib/github-enterprise';
import {
  CLONES_DIR,
  githubFullNameOf,
  isValidOwnerRepo,
  listLocalRepos,
  readActiveRepoRecord,
  resolveRepoRoot,
  writeActiveRepo,
} from './active-repo';
import { getStoredGitHubConnection } from './github-auth';
import { activeHost } from './hosts/active-host';
import { cloneRemoteRepo, listRemoteRepos, remoteRepoExists } from './hosts/remote-repos';
import { hostProcedure, protectedProcedure, providerAccessToken, t } from './procedure';
import { WORKSPACE_ROOT } from './workspace-path';

/**
 * Repo selector procedures (docs/plans/repo-selector.md): local
 * workspace folders + clones, ALL of the user's GitHub repos (full
 * pagination), public GitHub search, clone-and-activate.
 */

async function githubToken(
  headers: Headers,
  userId: string,
): Promise<{ token: string; hostname: string } | null> {
  try {
    return { token: await providerAccessToken(headers, 'github'), hostname: 'github.com' };
  } catch {
    return getStoredGitHubConnection(userId);
  }
}

async function runGithub<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    const status = (error as { status?: number })?.status;
    const message = error instanceof Error ? error.message : 'GitHub API request failed';
    throw new TRPCError({
      code: status === 404 ? 'NOT_FOUND' : 'BAD_GATEWAY',
      message: status ? `GitHub API ${status}: ${message}` : message,
    });
  }
}

interface GithubRepoSummary {
  fullName: string;
  private: boolean;
  description: string | null;
  language: string | null;
  stars: number;
  updatedAt: string | null;
  cloned: boolean;
}

function summarise(
  repo: {
    full_name: string;
    private: boolean;
    description: string | null;
    language: string | null;
    stargazers_count: number;
    updated_at: string | null;
  },
  clonedFullNames: Set<string>,
): GithubRepoSummary {
  return {
    fullName: repo.full_name,
    private: repo.private,
    description: repo.description,
    language: repo.language,
    stars: repo.stargazers_count,
    updatedAt: repo.updated_at,
    cloned: clonedFullNames.has(repo.full_name.toLowerCase()),
  };
}

async function clonedFullNames(userId: string): Promise<Set<string>> {
  const host = await activeHost(userId);
  const local = host.kind === 'ssh' ? await listRemoteRepos(host) : await listLocalRepos();
  return new Set(
    local
      .map((repo) => repo.fullName?.toLowerCase())
      .filter((fullName): fullName is string => Boolean(fullName)),
  );
}

const ownerRepoInput = z.object({
  owner: z.string().trim().min(1).max(39),
  repo: z.string().trim().min(1).max(100),
});

function assertOwnerRepo(owner: string, repo: string): void {
  if (!isValidOwnerRepo(owner, repo)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid repository: ${owner}/${repo}` });
  }
}

export const reposRouter = t.router({
  active: protectedProcedure.query(async ({ ctx }) => {
    const host = await activeHost(ctx.session.user.id);
    return readActiveRepoRecord(
      ctx.session.user.id,
      host.kind === 'ssh' ? String(host.id) : 'local',
    );
  }),

  setActive: hostProcedure
    .input(z.object({ id: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const host = await activeHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        if (!(await remoteRepoExists(host, input.id))) {
          throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown repository: ${input.id}` });
        }
        const label =
          input.id === 'remote:.'
            ? host.defaultPath?.trim() || 'Home'
            : (input.id
                .split('/')
                .at(-1)
                ?.replace(/^remote:/, '') ?? input.id);
        const fullName = input.id.startsWith('remote-clone:')
          ? input.id.slice('remote-clone:'.length)
          : null;
        return writeActiveRepo(
          ctx.session.user.id,
          { id: input.id, label, fullName },
          String(host.id),
        );
      }
      const root = await resolveRepoRoot(input.id);
      if (!root) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown repository: ${input.id}` });
      }
      const label = input.id.startsWith('clone:')
        ? (input.id.split('/')[1] ?? input.id)
        : input.id.slice('local:'.length);
      const fullName =
        (await githubFullNameOf(root)) ??
        (input.id.startsWith('clone:') ? input.id.slice('clone:'.length) : null);
      return writeActiveRepo(ctx.session.user.id, { id: input.id, label, fullName });
    }),

  local: hostProcedure.query(async ({ ctx }) => {
    const host = await activeHost(ctx.session.user.id);
    return { repos: host.kind === 'ssh' ? await listRemoteRepos(host) : await listLocalRepos() };
  }),

  /** ALL of the user's GitHub repos: every page, every affiliation. */
  mine: protectedProcedure.query(async ({ ctx }) => {
    const connection = await githubToken(ctx.headers, ctx.session.user.id);
    if (!connection) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'GitHub is not connected. Use Connect GitHub from the account menu.',
      });
    }
    const octokit = new Octokit({
      auth: connection.token,
      baseUrl: githubApiBaseUrl(connection.hostname),
    });
    const repos = await runGithub(() =>
      octokit.paginate(octokit.rest.repos.listForAuthenticatedUser, {
        per_page: 100,
        sort: 'updated',
        affiliation: 'owner,collaborator,organization_member',
      }),
    );
    const cloned = await clonedFullNames(ctx.session.user.id);
    return { repos: repos.map((repo) => summarise(repo, cloned)), total: repos.length };
  }),

  /** Public GitHub search across all of GitHub. */
  search: protectedProcedure
    .input(z.object({ query: z.string().trim().min(1).max(200) }))
    .query(async ({ ctx, input }) => {
      const connection = await githubToken(ctx.headers, ctx.session.user.id);
      const octokit = new Octokit(
        connection
          ? { auth: connection.token, baseUrl: githubApiBaseUrl(connection.hostname) }
          : {},
      );
      const { data } = await runGithub(() =>
        octokit.rest.search.repos({
          q: input.query,
          per_page: 30,
          sort: 'stars',
          order: 'desc',
        }),
      );
      const cloned = await clonedFullNames(ctx.session.user.id);
      return {
        repos: data.items.map((repo) => summarise(repo, cloned)),
        total: data.total_count,
      };
    }),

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
    const connection = await githubToken(ctx.headers, ctx.session.user.id);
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
});
