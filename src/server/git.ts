import { existsSync } from 'node:fs';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { type SimpleGit, simpleGit } from 'simple-git';
import { z } from 'zod';
import { singleHunkPatch, splitFileDiff } from '../lib/diff-hunks';
import type { HostInfo } from '../lib/host-types';
import { activeRepoRoot } from './active-repo';
import { effectiveHost } from './hosts/effective-host';
import { remoteGit, remoteGitBranches, remoteGitLog, remoteGitStatus } from './hosts/remote-git';
import { hostProcedure, t } from './procedure';

/** Selected SSH host, or null for Local fast paths. */
async function remoteHost(userId: string): Promise<HostInfo | null> {
  const host = await effectiveHost(userId);
  return host.kind === 'ssh' ? host : null;
}

import { isEnvFile, isInternalWorkspacePath } from './workspace-path';

const ROOT = process.cwd();

/** One simple-git instance per active-repo root (repo selector). */
const gitInstances = new Map<string, SimpleGit>();

function getGit(root: string = ROOT): SimpleGit {
  let instance = gitInstances.get(root);
  if (!instance) {
    const bundled = path.join(ROOT, 'node_modules', 'dugite', 'git', 'bin', 'git');
    instance = simpleGit({
      baseDir: root,
      binary: existsSync(bundled) ? bundled : 'git',
      allowEnvironment: ['GIT_TERMINAL_PROMPT'],
    }).env('GIT_TERMINAL_PROMPT', '0');
    gitInstances.set(root, instance);
  }
  return instance;
}

export async function gitForUser(userId: string): Promise<{ git: SimpleGit; root: string }> {
  const root = await activeRepoRoot(userId);
  return { git: getGit(root), root };
}

/** Surface git's stderr (carried in the error message) to the client. */
export async function runGit<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    const message = error instanceof Error ? error.message.trim() : 'Git operation failed';
    throw new TRPCError({ code: 'BAD_REQUEST', message });
  }
}

const BRANCH_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

function validateBranchName(name: string): string {
  if (
    !BRANCH_PATTERN.test(name) ||
    name.includes('..') ||
    name.includes('//') ||
    name.includes('@{') ||
    name.endsWith('/') ||
    name.endsWith('.') ||
    name.endsWith('.lock')
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid branch name: ${name}` });
  }
  return name;
}

const REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/~^-]*$/;

function validateRef(ref: string): string {
  if (ref === 'index') return ref;
  if (!REF_PATTERN.test(ref) || ref.includes('..') || ref.includes('@{')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid git ref: ${ref}` });
  }
  return ref;
}

function validateRepoPath(input: string, root: string = ROOT): string {
  if (
    input.startsWith('-') ||
    path.isAbsolute(input) ||
    input.split('/').includes('..') ||
    input.includes('\0')
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid path: ${input}` });
  }
  if (isEnvFile(input)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Environment files are not accessible through the git client',
    });
  }
  if (isInternalWorkspacePath(input, root)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'App-internal directories are not accessible through the git client',
    });
  }
  return input;
}

const branchInput = z.string().trim().min(1).max(255);
const repoPathInput = z.string().min(1).max(1024);
const pathsInput = z.array(repoPathInput).min(1).max(500);

/**
 * Drop env-file sections from a unified diff. `git.diff` without a path
 * must never leak `.env*` contents (audit 2026-12-27, security #2);
 * `.env.example` stays visible. Section paths come from the
 * `diff --git a/<path> b/<path>` header (quoted when special chars).
 */
export function filterEnvFileDiffSections(diff: string, root: string = ROOT): string {
  if (!diff.includes('diff --git ')) return diff;
  const sections = diff.split(/(?=^diff --git )/m);
  return sections
    .filter((section) => {
      const header = /^diff --git (?:"a\/(.+?)"|a\/(\S+)) (?:"b\/(.+?)"|b\/(\S+))/m.exec(section);
      if (!header) return true;
      const paths = [header[1] ?? header[2], header[3] ?? header[4]].filter(
        (value): value is string => Boolean(value),
      );
      return !paths.some(
        (filePath) => isEnvFile(filePath) || isInternalWorkspacePath(filePath, root),
      );
    })
    .join('');
}

export const gitRouter = t.router({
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
        const ref = validateRef(input.ref ?? 'HEAD');
        const spec = ref === 'index' ? `:${filePath}` : `${ref}:${filePath}`;
        const content = await remoteGit(remote, ['show', spec]).catch(() => '');
        return { path: filePath, ref, content };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const filePath = validateRepoPath(input.path, root);
      const ref = validateRef(input.ref ?? 'HEAD');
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
        return { ok: true as const };
      }
      const { git, root } = await gitForUser(ctx.session.user.id);
      const paths = input.paths.map((entry) => validateRepoPath(entry, root));
      if (input.mode === 'untracked') {
        await runGit(() => git.raw(['clean', '-f', '--', ...paths]));
      } else if (input.mode === 'staged') {
        await runGit(() => git.raw(['restore', '--staged', '--worktree', '--', ...paths]));
      } else {
        await runGit(() => git.raw(['restore', '--worktree', '--', ...paths]));
      }
      return { ok: true as const };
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
          await remoteGit(remote, ['diff', `${base}...HEAD`]).catch(() => ''),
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
        await runGit(() => git.diff([`${base}...HEAD`])).catch(() => ''),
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

  /** Hunks of one file's diff, for per-hunk agent-diff review. */
  hunks: hostProcedure
    .input(z.object({ path: repoPathInput, staged: z.boolean().default(false) }))
    .query(async ({ ctx, input }) => {
      const remote = await remoteHost(ctx.session.user.id);
      if (remote) {
        const filePath = validateRepoPath(input.path);
        const args = input.staged ? ['diff', '--cached', '--', filePath] : ['diff', '--', filePath];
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
      const args = input.staged ? ['--cached', '--', filePath] : ['--', filePath];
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
        action: z.enum(['accept', 'reject']),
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
        else if (input.action === 'reject' && input.staged) {
          await remoteGit(remote, ['apply', '--cached', '--reverse', '--unidiff-zero'], {
            stdin: patch,
          });
          await remoteGit(remote, ['apply', '--reverse', '--unidiff-zero'], { stdin: patch }).catch(
            () => undefined,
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
          const bundled = path.join(ROOT, 'node_modules', 'dugite', 'git', 'bin', 'git');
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
        } else if (input.action === 'reject' && input.staged) {
          await applyPatch(['--cached', '--reverse', '--unidiff-zero']);
          await applyPatch(['--reverse', '--unidiff-zero']).catch(() => undefined);
        }
        // accept + staged: already accepted into the index; no-op.
      });
      return { ok: true as const };
    }),

  fetch: hostProcedure.mutation(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const output = await remoteGit(remote, ['fetch', '--all', '--prune']);
      return { output: output.trim() || 'Fetch complete' };
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const result = await runGit(() => git.fetch(['--all', '--prune']));
    return { output: result.raw.trim() || 'Fetch complete' };
  }),

  pull: hostProcedure.mutation(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const output = await remoteGit(remote, ['pull']);
      return { output: output.trim() || 'Already up to date' };
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const result = await runGit(() => git.pull());
    const { changes, insertions, deletions } = result.summary;
    return {
      output:
        changes === 0
          ? 'Already up to date'
          : `Pulled ${result.files.length} file(s): ${insertions} insertion(s), ${deletions} deletion(s)`,
    };
  }),

  push: hostProcedure.mutation(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const output = await remoteGit(remote, ['push']);
      return { output: output.trim() || 'Everything up-to-date' };
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const result = await runGit(() => git.push());
    const updated = result.pushed.filter((item) => !item.alreadyUpdated);
    return {
      output:
        updated.length === 0
          ? 'Everything up-to-date'
          : `Pushed ${updated.map((item) => `${item.local} -> ${item.remote}`).join(', ')}`,
    };
  }),

  remotes: hostProcedure.query(async ({ ctx }) => {
    const remote = await remoteHost(ctx.session.user.id);
    if (remote) {
      const out = await remoteGit(remote, ['remote', '-v']);
      const seen = new Map<string, string>();
      for (const line of out.split('\n')) {
        const m = /^(\S+)\s+(\S+)\s+\(fetch\)/.exec(line);
        if (m) seen.set(m[1], m[2]);
      }
      return { remotes: [...seen].map(([name, url]) => ({ name, url })) };
    }
    const { git } = await gitForUser(ctx.session.user.id);
    const remotes = await runGit(() => git.getRemotes(true));
    return {
      remotes: remotes.map((remote) => ({ name: remote.name, url: remote.refs.fetch })),
    };
  }),
});
