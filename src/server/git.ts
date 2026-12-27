import { existsSync } from 'node:fs';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { type SimpleGit, simpleGit } from 'simple-git';
import { z } from 'zod';
import { protectedProcedure, t } from './procedure';

const ROOT = process.cwd();

let gitInstance: SimpleGit | undefined;

function getGit(): SimpleGit {
  if (!gitInstance) {
    const bundled = path.join(ROOT, 'node_modules', 'dugite', 'git', 'bin', 'git');
    gitInstance = simpleGit({
      baseDir: ROOT,
      binary: existsSync(bundled) ? bundled : 'git',
      allowEnvironment: ['GIT_TERMINAL_PROMPT'],
    }).env('GIT_TERMINAL_PROMPT', '0');
  }
  return gitInstance;
}

/** Surface git's stderr (carried in the error message) to the client. */
async function runGit<T>(operation: () => Promise<T>): Promise<T> {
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

function validateRepoPath(input: string): string {
  if (
    input.startsWith('-') ||
    path.isAbsolute(input) ||
    input.split('/').includes('..') ||
    input.includes('\0')
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid path: ${input}` });
  }
  const base = path.posix.basename(input);
  if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Environment files are not accessible through the git client',
    });
  }
  return input;
}

const branchInput = z.string().trim().min(1).max(255);
const repoPathInput = z.string().min(1).max(1024);
const pathsInput = z.array(repoPathInput).min(1).max(500);

export const gitRouter = t.router({
  status: protectedProcedure.query(async () => {
    const status = await runGit(() => getGit().status());
    const staged: Array<{ path: string; status: string }> = [];
    const unstaged: Array<{ path: string; status: string }> = [];
    const untracked: string[] = [];
    for (const file of status.files) {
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
      ahead: status.ahead,
      behind: status.behind,
      staged,
      unstaged,
      untracked,
    };
  }),

  log: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(500).optional() }).optional())
    .query(async ({ input }) => {
      const log = await runGit(() => getGit().log({ maxCount: input?.limit ?? 50 }));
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

  branches: protectedProcedure.query(async () => {
    const summary = await runGit(() => getGit().branch(['-a']));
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

  diff: protectedProcedure
    .input(z.object({ path: repoPathInput.optional(), staged: z.boolean().optional() }).optional())
    .query(async ({ input }) => {
      const args: string[] = [];
      if (input?.staged) args.push('--cached');
      if (input?.path) args.push('--', validateRepoPath(input.path));
      const diff = await runGit(() => getGit().diff(args));
      return { diff };
    }),

  show: protectedProcedure
    .input(z.object({ path: repoPathInput, ref: z.string().trim().min(1).max(255).optional() }))
    .query(async ({ input }) => {
      const filePath = validateRepoPath(input.path);
      const ref = validateRef(input.ref ?? 'HEAD');
      const git = getGit();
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

  stage: protectedProcedure.input(z.object({ paths: pathsInput })).mutation(async ({ input }) => {
    const paths = input.paths.map(validateRepoPath);
    await runGit(() => getGit().add(paths));
    return { ok: true as const };
  }),

  unstage: protectedProcedure.input(z.object({ paths: pathsInput })).mutation(async ({ input }) => {
    const paths = input.paths.map(validateRepoPath);
    await runGit(() => getGit().raw(['reset', '--', ...paths]));
    return { ok: true as const };
  }),

  /**
   * Discard changes: 'worktree' restores unstaged edits (staged copy
   * kept), 'staged' drops staged + worktree changes back to HEAD,
   * 'untracked' deletes untracked files (git clean). Destructive — the
   * client confirms first when general.confirmDestructive is on.
   */
  discard: protectedProcedure
    .input(
      z.object({
        paths: pathsInput,
        mode: z.enum(['worktree', 'staged', 'untracked']),
      }),
    )
    .mutation(async ({ input }) => {
      const paths = input.paths.map(validateRepoPath);
      const git = getGit();
      if (input.mode === 'untracked') {
        await runGit(() => git.raw(['clean', '-f', '--', ...paths]));
      } else if (input.mode === 'staged') {
        await runGit(() => git.raw(['restore', '--staged', '--worktree', '--', ...paths]));
      } else {
        await runGit(() => git.raw(['restore', '--worktree', '--', ...paths]));
      }
      return { ok: true as const };
    }),

  commit: protectedProcedure
    .input(z.object({ message: z.string().trim().min(1).max(5000) }))
    .mutation(async ({ input }) => {
      const result = await runGit(() => getGit().commit(input.message));
      return { hash: result.commit, summary: input.message.split('\n')[0] ?? input.message };
    }),

  checkout: protectedProcedure
    .input(z.object({ branch: branchInput }))
    .mutation(async ({ input }) => {
      const branch = validateBranchName(input.branch);
      await runGit(() => getGit().checkout(branch));
      return { branch };
    }),

  createBranch: protectedProcedure
    .input(z.object({ name: branchInput }))
    .mutation(async ({ input }) => {
      const name = validateBranchName(input.name);
      await runGit(() => getGit().checkoutLocalBranch(name));
      return { branch: name };
    }),

  fetch: protectedProcedure.mutation(async () => {
    const result = await runGit(() => getGit().fetch(['--all', '--prune']));
    return { output: result.raw.trim() || 'Fetch complete' };
  }),

  pull: protectedProcedure.mutation(async () => {
    const result = await runGit(() => getGit().pull());
    const { changes, insertions, deletions } = result.summary;
    return {
      output:
        changes === 0
          ? 'Already up to date'
          : `Pulled ${result.files.length} file(s): ${insertions} insertion(s), ${deletions} deletion(s)`,
    };
  }),

  push: protectedProcedure.mutation(async () => {
    const result = await runGit(() => getGit().push());
    const updated = result.pushed.filter((item) => !item.alreadyUpdated);
    return {
      output:
        updated.length === 0
          ? 'Everything up-to-date'
          : `Pushed ${updated.map((item) => `${item.local} -> ${item.remote}`).join(', ')}`,
    };
  }),

  remotes: protectedProcedure.query(async () => {
    const remotes = await runGit(() => getGit().getRemotes(true));
    return {
      remotes: remotes.map((remote) => ({ name: remote.name, url: remote.refs.fetch })),
    };
  }),
});
