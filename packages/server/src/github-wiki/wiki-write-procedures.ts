import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { githubWikiCloneUrl } from '@dockflow/client/lib/github-wiki-clone-url';
import { listWikiPages } from '@dockflow/client/lib/list-wiki-pages';
import { wikiCommitMessage } from '@dockflow/client/lib/wiki-commit-message';
import { wikiPathFromTitle } from '@dockflow/client/lib/wiki-path-from-title';
import { wikiTitleFromPath } from '@dockflow/client/lib/wiki-title-from-path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ownerRepoInput } from '../github';
import { protectedProcedure } from '../procedure';
import { commitAndPushWiki } from './commit-and-push-wiki';
import { githubViewerIdentity } from './github-viewer-identity';
import { runWikiGit } from './run-wiki-git';
import { wikiCloneDir } from './wiki-clone-dir';
import { MAX_PAGE_BYTES } from './wiki-constants';
import { wikiContext } from './wiki-context';
import { pagePathInput } from './wiki-inputs';
import { wikiPagePaths } from './wiki-page-paths';
import { withWikiLock } from './with-wiki-lock';

export const wikiWriteProcedures = {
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
      return withWikiLock(wikiCloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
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
        const identity = await githubViewerIdentity(ctx.headers, ctx.session.user.id);
        let working = clone;
        if (!clone.initialized) {
          // First page: initialise a local repo and push it as the wiki.
          await rm(clone.dir, { recursive: true, force: true });
          await mkdir(clone.dir, { recursive: true });
          const init = await runWikiGit(['init', '-b', 'master'], { cwd: clone.dir });
          if (!init.ok) {
            throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Could not initialise wiki' });
          }
          await runWikiGit(
            ['remote', 'add', 'origin', githubWikiCloneUrl(hostname, input.owner, input.repo)],
            { cwd: clone.dir },
          );
          working = { ...clone, branch: 'master', initialized: true };
        }
        const existing = listWikiPages(await wikiPagePaths(working));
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
          await runWikiGit(['mv', targetPath, finalPath], { cwd: working.dir });
        }
        await mkdir(path.dirname(path.join(working.dir, finalPath)), { recursive: true });
        await writeFile(path.join(working.dir, finalPath), input.content, 'utf8');
        const sha = await commitAndPushWiki(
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
      return withWikiLock(wikiCloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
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
        const identity = await githubViewerIdentity(ctx.headers, ctx.session.user.id);
        const removed = await runWikiGit(['rm', '--', input.path], { cwd: clone.dir });
        if (!removed.ok) {
          throw new TRPCError({ code: 'NOT_FOUND', message: `Wiki page ${input.path} not found` });
        }
        const sha = await commitAndPushWiki(
          clone,
          token,
          identity,
          wikiCommitMessage('delete', wikiTitleFromPath(input.path)),
        );
        return { path: input.path, sha };
      });
    }),
};
