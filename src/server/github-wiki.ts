import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { githubWikiCloneUrl } from '../lib/github-enterprise';
import {
  classifyWikiPage,
  isWikiPagePath,
  listWikiPages,
  parseWikiHistory,
  searchWikiPages,
  wikiCommitMessage,
  wikiPathFromTitle,
  wikiTitleFromPath,
} from '../lib/github-wiki';
import { githubClient, ownerRepoInput, runGithub } from './github';
import { getStoredGitHubConnection } from './github-auth';
import { protectedProcedure, providerAccessToken } from './procedure';
import { WORKSPACE_ROOT } from './workspace-path';

/**
 * GitHub wiki procedures (Repository parity slice 22,
 * docs/parity/github.md §14). GitHub has no wiki API: the wiki is a
 * git repository at https://github.com/<owner>/<repo>.wiki.git.
 * The server keeps a per-account clone under data/github-wiki/,
 * fetches + hard-resets before every read/write (the clone is a
 * cache, never a working copy), and commits + pushes edits with
 * the viewer's identity. The token reaches git through an askpass
 * helper reading the environment — never argv, never the remote
 * URL, never .git/config. Auto-projected as MCP tools.
 */

const WIKI_ROOT = path.join(WORKSPACE_ROOT, 'data', 'github-wiki');
const MAX_PAGE_BYTES = 1024 * 1024;
const MAX_PAGES = 2000;

const pagePathInput = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(isWikiPagePath, 'Invalid wiki page path');

async function wikiToken(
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
  options: { cwd?: string; token?: string } = {},
): Promise<GitResult> {
  const askpass = path.join(WIKI_ROOT, '.askpass.sh');
  if (options.token) {
    await mkdir(WIKI_ROOT, { recursive: true });
    await writeFile(
      askpass,
      '#!/bin/sh\ncase "$1" in *sername*) echo x-access-token ;; *) echo "$DOCKFLOW_GH_TOKEN" ;; esac\n',
      { encoding: 'utf8', mode: 0o700 },
    );
    // Keep cached clones (and the askpass helper) out of the repo.
    await writeFile(path.join(WIKI_ROOT, '.gitignore'), '*\n', 'utf8').catch(() => undefined);
  }
  return new Promise((resolve) => {
    execFile(
      gitBinary(),
      args,
      {
        cwd: options.cwd,
        timeout: 120_000,
        maxBuffer: 16 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          ...(options.token ? { GIT_ASKPASS: askpass, DOCKFLOW_GH_TOKEN: options.token } : {}),
        },
      },
      (error, stdout, stderr) => {
        resolve({ stdout: stdout ?? '', stderr: stderr ?? '', ok: !error });
      },
    );
  });
}

/** Serialise operations per clone directory. */
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(key: string, run: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  const next = previous.then(run, run);
  locks.set(
    key,
    next.catch(() => undefined),
  );
  return next;
}

interface WikiClone {
  dir: string;
  branch: string;
  initialized: boolean;
  cloneError: string | null;
}

function cloneDir(userId: string, owner: string, repo: string): string {
  const safeUser = userId.replace(/[^A-Za-z0-9_-]/g, '_');
  return path.join(WIKI_ROOT, safeUser, owner, `${repo}.wiki`);
}

async function syncClone(
  userId: string,
  owner: string,
  repo: string,
  token: string,
  hostname: string,
): Promise<WikiClone> {
  const dir = cloneDir(userId, owner, repo);
  const url = githubWikiCloneUrl(hostname, owner, repo);
  if (existsSync(path.join(dir, '.git'))) {
    await git(['remote', 'set-url', 'origin', url], { cwd: dir });
    const fetched = await git(['fetch', '--prune', 'origin'], { cwd: dir, token });
    if (fetched.ok) {
      const head = await git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], {
        cwd: dir,
      });
      const branch = head.stdout.trim().replace(/^origin\//, '') || 'master';
      await git(['reset', '--hard', `origin/${branch}`], { cwd: dir });
      await git(['clean', '-fd'], { cwd: dir });
      return { dir, branch, initialized: true, cloneError: null };
    }
    // Fetch failed: the wiki may have been deleted/reset upstream.
    await rm(dir, { recursive: true, force: true });
  }
  await mkdir(path.dirname(dir), { recursive: true });
  const cloned = await git(['clone', '--', url, dir], { token });
  if (!cloned.ok) {
    await rm(dir, { recursive: true, force: true });
    const detail = cloned.stderr.trim().split('\n').slice(-2).join(' ');
    return { dir, branch: 'master', initialized: false, cloneError: detail || null };
  }
  const head = await git(['symbolic-ref', '--short', 'HEAD'], { cwd: dir });
  return {
    dir,
    branch: head.stdout.trim() || 'master',
    initialized: true,
    cloneError: null,
  };
}

async function pagePaths(clone: WikiClone): Promise<string[]> {
  const listed = await git(['ls-files'], { cwd: clone.dir });
  return listed.stdout.split('\n').filter(Boolean).slice(0, MAX_PAGES);
}

async function readPageFile(clone: WikiClone, pagePath: string): Promise<string> {
  const absolute = path.join(clone.dir, pagePath);
  const info = await stat(absolute).catch(() => null);
  if (!info?.isFile()) {
    throw new TRPCError({ code: 'NOT_FOUND', message: `Wiki page ${pagePath} not found` });
  }
  if (info.size > MAX_PAGE_BYTES) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Wiki page ${pagePath} is larger than 1 MiB`,
    });
  }
  return readFile(absolute, 'utf8');
}

interface WikiContext {
  clone: WikiClone;
  enabled: boolean;
  canPush: boolean;
  token: string;
  hostname: string;
}

async function wikiContext(
  headers: Headers,
  userId: string,
  owner: string,
  repo: string,
): Promise<WikiContext> {
  const octokit = await githubClient(headers, userId);
  const { data } = await runGithub(() => octokit.rest.repos.get({ owner, repo }));
  const { token, hostname } = await wikiToken(headers, userId);
  const clone = data.has_wiki
    ? await syncClone(userId, owner, repo, token, hostname)
    : {
        dir: cloneDir(userId, owner, repo),
        branch: 'master',
        initialized: false,
        cloneError: null,
      };
  return {
    clone,
    enabled: Boolean(data.has_wiki),
    canPush: Boolean(data.permissions?.push),
    token,
    hostname,
  };
}

async function commitAndPush(
  clone: WikiClone,
  token: string,
  identity: { name: string; email: string },
  message: string,
): Promise<string> {
  const added = await git(['add', '-A'], { cwd: clone.dir });
  if (!added.ok) throw new TRPCError({ code: 'BAD_GATEWAY', message: 'git add failed' });
  const status = await git(['status', '--porcelain'], { cwd: clone.dir });
  if (!status.stdout.trim()) return 'unchanged';
  const committed = await git(
    [
      '-c',
      `user.name=${identity.name}`,
      '-c',
      `user.email=${identity.email}`,
      'commit',
      '-m',
      message,
    ],
    { cwd: clone.dir },
  );
  if (!committed.ok) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Wiki commit failed: ${committed.stderr.trim().split('\n').at(-1) ?? ''}`,
    });
  }
  const pushed = await git(['push', 'origin', `HEAD:${clone.branch}`], {
    cwd: clone.dir,
    token,
  });
  if (!pushed.ok) {
    await git(['reset', '--hard', `origin/${clone.branch}`], { cwd: clone.dir }).catch(
      () => undefined,
    );
    const detail = pushed.stderr.trim().split('\n').slice(-3).join(' ');
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Wiki push failed (the wiki may have changed, or you may not have write access): ${detail}`,
    });
  }
  const head = await git(['rev-parse', 'HEAD'], { cwd: clone.dir });
  return head.stdout.trim();
}

async function viewerIdentity(headers: Headers, userId: string) {
  const octokit = await githubClient(headers, userId);
  const { data } = await runGithub(() => octokit.rest.users.getAuthenticated());
  return {
    name: data.name?.trim() || data.login,
    email: data.email?.trim() || `${data.id}+${data.login}@users.noreply.github.com`,
  };
}

export const githubWikiProcedures = {
  /** Wiki state + page list + sidebar/footer/header contents. */
  githubWiki: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    return withLock(cloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
      const { clone, enabled, canPush, hostname } = await wikiContext(
        ctx.headers,
        ctx.session.user.id,
        input.owner,
        input.repo,
      );
      const pages = clone.initialized ? listWikiPages(await pagePaths(clone)) : [];
      const special = async (kind: string) => {
        const page = pages.find((entry) => entry.kind === kind);
        return page ? readPageFile(clone, page.path).catch(() => null) : null;
      };
      return {
        enabled,
        initialized: clone.initialized,
        branch: clone.branch,
        canPush,
        cloneUrl: githubWikiCloneUrl(hostname, input.owner, input.repo),
        cloneError: clone.initialized ? null : clone.cloneError,
        pages,
        sidebar: await special('sidebar'),
        footer: await special('footer'),
        header: await special('header'),
      };
    });
  }),

  /** One page's content, optionally at a historical revision. */
  githubWikiPage: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: pagePathInput,
        sha: z
          .string()
          .regex(/^[0-9a-f]{7,64}$/i)
          .optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      return withLock(cloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
        const { clone } = await wikiContext(
          ctx.headers,
          ctx.session.user.id,
          input.owner,
          input.repo,
        );
        if (!clone.initialized) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'This wiki has no pages yet' });
        }
        const ref = classifyWikiPage(input.path);
        let content: string;
        if (input.sha) {
          const shown = await git(['show', `${input.sha}:${input.path}`], { cwd: clone.dir });
          if (!shown.ok) {
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: `Page ${input.path} did not exist at ${input.sha.slice(0, 7)}`,
            });
          }
          content = shown.stdout;
        } else {
          content = await readPageFile(clone, input.path);
        }
        return {
          path: input.path,
          title: ref?.title ?? wikiTitleFromPath(input.path),
          kind: ref?.kind ?? 'page',
          content,
          sha: input.sha ?? null,
        };
      });
    }),

  /** Commit history for one page (follows renames). */
  githubWikiHistory: protectedProcedure
    .input(ownerRepoInput.extend({ path: pagePathInput }))
    .query(async ({ ctx, input }) => {
      return withLock(cloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
        const { clone } = await wikiContext(
          ctx.headers,
          ctx.session.user.id,
          input.owner,
          input.repo,
        );
        if (!clone.initialized) return { entries: [] };
        const log = await git(
          [
            'log',
            '--follow',
            '--max-count=100',
            '--format=%H%x1f%an%x1f%ae%x1f%aI%x1f%s%x1e',
            '--',
            input.path,
          ],
          { cwd: clone.dir },
        );
        return { entries: parseWikiHistory(log.stdout) };
      });
    }),

  /** Full-text search across page titles and bodies. */
  githubWikiSearch: protectedProcedure
    .input(ownerRepoInput.extend({ query: z.string().trim().min(1).max(200) }))
    .query(async ({ ctx, input }) => {
      return withLock(cloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
        const { clone } = await wikiContext(
          ctx.headers,
          ctx.session.user.id,
          input.owner,
          input.repo,
        );
        if (!clone.initialized) return { hits: [] };
        const pages = listWikiPages(await pagePaths(clone)).filter((page) => page.kind === 'page');
        const bodies = await Promise.all(
          pages.map(async (page) => ({
            path: page.path,
            title: page.title,
            content: await readPageFile(clone, page.path).catch(() => ''),
          })),
        );
        return { hits: searchWikiPages(bodies, input.query) };
      });
    }),

  /**
   * Create or update a page. Without `path` the filename derives
   * from the title; with `path`, a changed title renames the file.
   * Creates the wiki itself (first push) when it has no pages yet.
   */
  githubWikiSavePage: protectedProcedure
    .input(
      ownerRepoInput.extend({
        path: pagePathInput.optional(),
        title: z.string().trim().min(1).max(200),
        content: z.string().max(MAX_PAGE_BYTES),
        message: z.string().trim().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return withLock(cloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
        const { clone, enabled, canPush, token, hostname } = await wikiContext(
          ctx.headers,
          ctx.session.user.id,
          input.owner,
          input.repo,
        );
        if (!enabled) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: 'The wiki is disabled for this repository (Settings → Features → Wiki).',
          });
        }
        if (!canPush) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'You do not have write access to this repository wiki.',
          });
        }
        const identity = await viewerIdentity(ctx.headers, ctx.session.user.id);
        let working = clone;
        if (!clone.initialized) {
          // First page: initialise a local repo and push it as the wiki.
          await rm(clone.dir, { recursive: true, force: true });
          await mkdir(clone.dir, { recursive: true });
          const init = await git(['init', '-b', 'master'], { cwd: clone.dir });
          if (!init.ok) {
            throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Could not initialise wiki' });
          }
          await git(
            ['remote', 'add', 'origin', githubWikiCloneUrl(hostname, input.owner, input.repo)],
            { cwd: clone.dir },
          );
          working = { ...clone, branch: 'master', initialized: true };
        }
        const existing = listWikiPages(await pagePaths(working));
        const targetPath =
          input.path ??
          wikiPathFromTitle(input.title) ??
          (() => {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid page title' });
          })();
        const isNew = !existing.some((page) => page.path === targetPath);
        if (input.path && isNew) {
          throw new TRPCError({ code: 'NOT_FOUND', message: `Wiki page ${input.path} not found` });
        }
        if (!input.path && !isNew) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: `A wiki page titled “${input.title}” already exists`,
          });
        }
        // Title change on an existing page renames the file, keeping
        // its folder and extension (special pages keep their name).
        let finalPath = targetPath;
        const current = existing.find((page) => page.path === targetPath);
        if (current && current.kind === 'page') {
          const renamed = wikiPathFromTitle(input.title, current.extension);
          if (renamed) {
            const folder = targetPath.includes('/')
              ? `${targetPath.slice(0, targetPath.lastIndexOf('/'))}/`
              : '';
            finalPath = `${folder}${renamed}`;
          }
        }
        if (finalPath !== targetPath) {
          if (existing.some((page) => page.path === finalPath)) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: `A wiki page titled “${input.title}” already exists`,
            });
          }
          await git(['mv', targetPath, finalPath], { cwd: working.dir });
        }
        await mkdir(path.dirname(path.join(working.dir, finalPath)), { recursive: true });
        await writeFile(path.join(working.dir, finalPath), input.content, 'utf8');
        const sha = await commitAndPush(
          working,
          token,
          identity,
          input.message ||
            wikiCommitMessage(isNew ? 'create' : 'update', wikiTitleFromPath(finalPath)),
        );
        return { path: finalPath, title: wikiTitleFromPath(finalPath), sha, created: isNew };
      });
    }),

  /** Delete a page (commit + push). */
  githubWikiDeletePage: protectedProcedure
    .input(ownerRepoInput.extend({ path: pagePathInput }))
    .mutation(async ({ ctx, input }) => {
      return withLock(cloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
        const { clone, canPush, token } = await wikiContext(
          ctx.headers,
          ctx.session.user.id,
          input.owner,
          input.repo,
        );
        if (!clone.initialized) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'This wiki has no pages yet' });
        }
        if (!canPush) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'You do not have write access to this repository wiki.',
          });
        }
        const identity = await viewerIdentity(ctx.headers, ctx.session.user.id);
        const removed = await git(['rm', '--', input.path], { cwd: clone.dir });
        if (!removed.ok) {
          throw new TRPCError({ code: 'NOT_FOUND', message: `Wiki page ${input.path} not found` });
        }
        const sha = await commitAndPush(
          clone,
          token,
          identity,
          wikiCommitMessage('delete', wikiTitleFromPath(input.path)),
        );
        return { path: input.path, sha };
      });
    }),
};
