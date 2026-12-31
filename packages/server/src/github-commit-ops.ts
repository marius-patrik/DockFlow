import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { branchNameForCommitOp } from '@dockflow/client/lib/branch-name-for-commit-op';
import { commitOpConflictMessage } from '@dockflow/client/lib/commit-op-conflict-message';
import { commitOpPullBody } from '@dockflow/client/lib/commit-op-pull-body';
import { commitOpPullTitle } from '@dockflow/client/lib/commit-op-pull-title';
import { commitSubject } from '@dockflow/client/lib/commit-subject';
import { githubCloneUrl } from '@dockflow/client/lib/github-clone-url';
import { isMergeCommit } from '@dockflow/client/lib/is-merge-commit';
import { parseConflictedFiles } from '@dockflow/client/lib/parse-conflicted-files';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type {
  CommitOpKind,
  CommitOpTarget,
} from '@dockflow/plugin-forge/functions/github-commit-ops';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from './github';
import { getStoredGitHubConnection } from './github-auth';
import { hostProcedure } from './procedure';
import { providerAccessToken } from './provider-access-token';
import { WORKSPACE_ROOT } from './workspace-path';

/**
 * GitHub revert / cherry-pick procedures (Repository parity
 * slice 24, .agents/requirements/github.md §4). GitHub's API has no revert
 * or cherry-pick operation, so the server does what github.com's
 * Revert button does, with real git: partial-clone the repository
 * into a throwaway directory under data/, check out the target
 * branch, run `git revert` / `git cherry-pick -x` (merge commits
 * use mainline parent 1), push a new branch and open a pull
 * request into the target branch. A conflict aborts cleanly and
 * reports the conflicting files — no branch, no PR, no partial
 * state. The token reaches git through an askpass helper reading
 * the environment, never argv/URL/.git/config (same contract as
 * the wiki and import slices). Host-access gated like the other
 * server-side git work; auto-projected as MCP tools.
 */

const OPS_ROOT = path.join(WORKSPACE_ROOT, 'data', 'github-commit-ops');

const shaInput = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{7,64}$/i, 'Invalid commit sha');
const branchNameInput = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'Invalid branch name')
  .refine(
    (value) => !value.includes('..') && !value.endsWith('/') && !value.endsWith('.lock'),
    'Invalid branch name',
  );

async function githubToken(
  headers: Headers,
  userId: string,
): Promise<{ token: string; hostname: string }> {
  try {
    return { token: await providerAccessToken(headers, 'github'), hostname: 'github.com' };
  } catch {
    const stored = await getStoredGitHubConnection(userId);
    if (!stored) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'GitHub is not connected. Use Connect GitHub (device code) first.',
      });
    }
    return stored;
  }
}

function gitBinary(): string {
  const bundled = path.join(WORKSPACE_ROOT, 'node_modules', 'dugite', 'git', 'bin', 'git');
  return existsSync(bundled) ? bundled : 'git';
}

interface GitResult {
  stdout: string;
  stderr: string;
  ok: boolean;
}

async function git(
  args: string[],
  options: { cwd?: string; token?: string; identity?: { name: string; email: string } } = {},
): Promise<GitResult> {
  const askpass = path.join(OPS_ROOT, '.askpass.sh');
  if (options.token) {
    await mkdir(OPS_ROOT, { recursive: true });
    await writeFile(
      askpass,
      '#!/bin/sh\ncase "$1" in *sername*) echo x-access-token ;; *) echo "$DOCKFLOW_GH_TOKEN" ;; esac\n',
      { encoding: 'utf8', mode: 0o700 },
    );
    await writeFile(path.join(OPS_ROOT, '.gitignore'), '*\n', 'utf8').catch((error: unknown) => {
      ignoreCaughtError(
        'git in github commit ops',
        error,
        'create-only guard file may already exist',
      );
    });
  }
  return new Promise((resolve) => {
    execFile(
      gitBinary(),
      args,
      {
        cwd: options.cwd,
        timeout: 180_000,
        maxBuffer: 16 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          ...(options.token ? { GIT_ASKPASS: askpass, DOCKFLOW_GH_TOKEN: options.token } : {}),
          ...(options.identity
            ? {
                GIT_AUTHOR_NAME: options.identity.name,
                GIT_AUTHOR_EMAIL: options.identity.email,
                GIT_COMMITTER_NAME: options.identity.name,
                GIT_COMMITTER_EMAIL: options.identity.email,
              }
            : {}),
        },
      },
      (error, stdout, stderr) => {
        resolve({ stdout: stdout ?? '', stderr: stderr ?? '', ok: !error });
      },
    );
  });
}

function gitFailure(action: string, result: GitResult): TRPCError {
  const detail = result.stderr.trim().split('\n').slice(-3).join(' ');
  return new TRPCError({
    code: 'BAD_GATEWAY',
    message: `${action} failed${detail ? `: ${detail}` : ''}`,
  });
}

interface CommitOpInput {
  owner: string;
  repo: string;
  sha: string;
  baseBranch?: string | undefined;
}

async function runCommitOp(
  kind: CommitOpKind,
  headers: Headers,
  userId: string,
  input: CommitOpInput,
) {
  const octokit = await githubClient(headers, userId);
  const { token, hostname } = await githubToken(headers, userId);
  const [repoInfo, commitInfo, viewer] = await Promise.all([
    runGithub(() => octokit.rest.repos.get({ owner: input.owner, repo: input.repo })),
    runGithub(() =>
      octokit.rest.repos.getCommit({ owner: input.owner, repo: input.repo, ref: input.sha }),
    ),
    runGithub(() => octokit.rest.users.getAuthenticated()),
  ]);
  if (repoInfo.data.permissions && !repoInfo.data.permissions.push) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message:
        `You do not have push access to ${input.owner}/${input.repo}, so a ` +
        `${kind} branch cannot be pushed there. Fork the repository first, ` +
        'or ask a maintainer to run it.',
    });
  }
  const target: CommitOpTarget = {
    owner: input.owner,
    repo: input.repo,
    sha: commitInfo.data.sha,
    subject: commitSubject(commitInfo.data.commit.message),
    baseBranch: input.baseBranch ?? repoInfo.data.default_branch,
    parentCount: commitInfo.data.parents.length,
  };
  if (target.parentCount === 0 && kind === 'revert') {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message:
        'A root commit has no parent to revert against; delete its files in a normal PR instead.',
    });
  }

  // Pick a head branch that does not already exist remotely.
  let headBranch = branchNameForCommitOp(kind, target.sha, target.subject);
  for (let attempt = 2; attempt <= 5; attempt += 1) {
    const exists = await octokit.rest.git
      .getRef({ owner: input.owner, repo: input.repo, ref: `heads/${headBranch}` })
      .then(() => true)
      .catch((error: unknown) => {
        ignoreCaughtError(
          'run commit op in github commit ops',
          error,
          'optional remote data; the fallback renders without it',
        );
        return false;
      });
    if (!exists) break;
    headBranch = branchNameForCommitOp(kind, target.sha, target.subject, String(attempt));
  }

  const identity = {
    name: viewer.data.name ?? viewer.data.login,
    email: `${viewer.data.id}+${viewer.data.login}@users.noreply.github.com`,
  };
  const workDir = path.join(OPS_ROOT, randomUUID());
  const cloneDir = path.join(workDir, 'repo');
  try {
    await mkdir(workDir, { recursive: true });
    const url = githubCloneUrl(hostname, input.owner, input.repo);
    const cloned = await git(
      [
        'clone',
        '--filter=blob:none',
        '--branch',
        target.baseBranch,
        '--single-branch',
        '--',
        url,
        cloneDir,
      ],
      { token },
    );
    if (!cloned.ok) throw gitFailure(`Cloning ${input.owner}/${input.repo}`, cloned);
    // The source commit may not be reachable from the target branch.
    const fetched = await git(['fetch', 'origin', target.sha], { cwd: cloneDir, token });
    if (!fetched.ok) throw gitFailure(`Fetching commit ${target.sha.slice(0, 7)}`, fetched);
    const branched = await git(['switch', '-c', headBranch], { cwd: cloneDir });
    if (!branched.ok) throw gitFailure(`Creating branch ${headBranch}`, branched);

    const mainline = isMergeCommit(target.parentCount) ? ['-m', '1'] : [];
    const operation =
      kind === 'revert'
        ? ['revert', '--no-edit', ...mainline, target.sha]
        : ['cherry-pick', '-x', ...mainline, target.sha];
    const applied = await git(operation, { cwd: cloneDir, identity });
    if (!applied.ok) {
      const conflicted = parseConflictedFiles(
        (await git(['diff', '--name-only', '--diff-filter=U'], { cwd: cloneDir })).stdout,
      );
      await git([kind === 'revert' ? 'revert' : 'cherry-pick', '--abort'], { cwd: cloneDir });
      if (conflicted.length) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: commitOpConflictMessage(kind, target, conflicted),
        });
      }
      const detail = `${applied.stdout}\n${applied.stderr}`;
      if (/empty|already applied|nothing to commit/i.test(detail)) {
        throw new TRPCError({
          code: 'CONFLICT',
          message:
            kind === 'revert'
              ? `Nothing to revert: ${target.sha.slice(0, 7)} is already reverted on ${target.baseBranch}, or its changes are no longer present.`
              : `Nothing to cherry-pick: ${target.sha.slice(0, 7)} is already applied on ${target.baseBranch}.`,
        });
      }
      throw gitFailure(kind === 'revert' ? 'git revert' : 'git cherry-pick', applied);
    }

    const head = await git(['rev-parse', 'HEAD'], { cwd: cloneDir });
    const pushed = await git(['push', 'origin', `HEAD:refs/heads/${headBranch}`], {
      cwd: cloneDir,
      token,
    });
    if (!pushed.ok) throw gitFailure(`Pushing branch ${headBranch}`, pushed);

    const { data: pull } = await runGithub(() =>
      octokit.rest.pulls.create({
        owner: input.owner,
        repo: input.repo,
        title: commitOpPullTitle(kind, target.subject),
        body: commitOpPullBody(kind, target),
        head: headBranch,
        base: target.baseBranch,
      }),
    );
    return {
      kind,
      branch: headBranch,
      baseBranch: target.baseBranch,
      commitSha: head.stdout.trim(),
      pullNumber: pull.number,
      pullTitle: pull.title,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'run commit op in github commit ops',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}

export const githubCommitOpsProcedures = {
  githubRevertCommit: hostProcedure
    .input(ownerRepoInput.extend({ sha: shaInput, baseBranch: branchNameInput.optional() }))
    .mutation(async ({ ctx, input }) =>
      runCommitOp('revert', ctx.headers, ctx.session.user.id, input),
    ),

  githubCherryPickCommit: hostProcedure
    .input(ownerRepoInput.extend({ sha: shaInput, targetBranch: branchNameInput }))
    .mutation(async ({ ctx, input }) =>
      runCommitOp('cherry-pick', ctx.headers, ctx.session.user.id, {
        owner: input.owner,
        repo: input.repo,
        sha: input.sha,
        baseBranch: input.targetBranch,
      }),
    ),
};
