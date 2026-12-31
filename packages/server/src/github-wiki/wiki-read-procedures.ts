import { classifyWikiPage } from '@dockflow/client/lib/classify-wiki-page';
import { githubWikiCloneUrl } from '@dockflow/client/lib/github-wiki-clone-url';
import { listWikiPages } from '@dockflow/client/lib/list-wiki-pages';
import { parseWikiHistory } from '@dockflow/client/lib/parse-wiki-history';
import { searchWikiPages } from '@dockflow/client/lib/search-wiki-pages';
import { wikiTitleFromPath } from '@dockflow/client/lib/wiki-title-from-path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ownerRepoInput } from '../github';
import { protectedProcedure } from '../procedure';
import { readWikiPageFile } from './read-wiki-page-file';
import { runWikiGit } from './run-wiki-git';
import { wikiCloneDir } from './wiki-clone-dir';
import { wikiContext } from './wiki-context';
import { pagePathInput } from './wiki-inputs';
import { wikiPagePaths } from './wiki-page-paths';
import { withWikiLock } from './with-wiki-lock';

export const wikiReadProcedures = {
  /** Wiki state + page list + sidebar/footer/header contents. */
  githubWiki: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    return withWikiLock(wikiCloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
      const { clone, enabled, canPush, hostname } = await wikiContext(
        ctx.headers,
        ctx.session.user.id,
        input.owner,
        input.repo,
      );
      const pages = clone.initialized ? listWikiPages(await wikiPagePaths(clone)) : [];
      const special = async (kind: string) => {
        const page = pages.find((entry) => entry.kind === kind);
        return page
          ? readWikiPageFile(clone, page.path).catch((error: unknown) => {
              ignoreCaughtError(
                'github wiki in wiki read procedures',
                error,
                'optional status query; the fallback reports unknown',
              );
              return null;
            })
          : null;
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
      return withWikiLock(wikiCloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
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
          const shown = await runWikiGit(['show', `${input.sha}:${input.path}`], {
            cwd: clone.dir,
          });
          if (!shown.ok) {
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: `Page ${input.path} did not exist at ${input.sha.slice(0, 7)}`,
            });
          }
          content = shown.stdout;
        } else {
          content = await readWikiPageFile(clone, input.path);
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
      return withWikiLock(wikiCloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
        const { clone } = await wikiContext(
          ctx.headers,
          ctx.session.user.id,
          input.owner,
          input.repo,
        );
        if (!clone.initialized) return { entries: [] };
        const log = await runWikiGit(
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
      return withWikiLock(wikiCloneDir(ctx.session.user.id, input.owner, input.repo), async () => {
        const { clone } = await wikiContext(
          ctx.headers,
          ctx.session.user.id,
          input.owner,
          input.repo,
        );
        if (!clone.initialized) return { hits: [] };
        const pages = listWikiPages(await wikiPagePaths(clone)).filter(
          (page) => page.kind === 'page',
        );
        const bodies = await Promise.all(
          pages.map(async (page) => ({
            path: page.path,
            title: page.title,
            content: await readWikiPageFile(clone, page.path).catch((error: unknown) => {
              ignoreCaughtError(
                'github wiki search in wiki read procedures',
                error,
                'malformed or absent input is an expected validation outcome',
              );
              return '';
            }),
          })),
        );
        return { hits: searchWikiPages(bodies, input.query) };
      });
    }),
};
