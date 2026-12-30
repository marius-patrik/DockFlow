import {
  browserBookmarks,
  browserDownloads,
  browserHistory,
  browserSessions,
} from '@dockflow/client/db/browser-schema';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, ilike, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { browserDownloadsKeysetPage } from '../browser-downloads-keyset-page';
import { browserHistoryKeysetPage } from '../browser-history-keyset-page';
import { decodeKeysetCursor } from '../decode-keyset-cursor';
import { protectedProcedure, requireDb, t } from '../procedure';
import { downloadToWorkspace } from './download-to-workspace';

const urlInput = z.string().min(1).max(8192);
const tabInput = z.object({
  id: z.string().min(1).max(128),
  url: z.string().max(8192),
  title: z.string().max(512).default(''),
  private: z.boolean().default(false),
});

function historyRow(row: typeof browserHistory.$inferSelect) {
  return {
    ...row,
    lastVisitedAt: row.lastVisitedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}
function bookmarkRow(row: typeof browserBookmarks.$inferSelect) {
  return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}
function downloadRow(row: typeof browserDownloads.$inferSelect) {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

export const browserRouter = t.router({
  history: t.router({
    list: protectedProcedure
      .input(
        z
          .object({
            query: z.string().max(256).optional(),
            cursor: z.string().min(1).max(512).optional(),
            limit: z.number().int().min(1).max(500).optional(),
          })
          .optional(),
      )
      .query(async ({ ctx, input }) => {
        // Keyset pagination on (last_visited_at, id) desc
        // (database.md §22): no OFFSET, so concurrent visits cannot
        // shift a page. Malformed cursors fail closed. Search
        // narrows in SQL before paging.
        const limit = input?.limit ?? 100;
        let cursor: ReturnType<typeof decodeKeysetCursor> | null = null;
        if (input?.cursor) {
          try {
            cursor = decodeKeysetCursor(input.cursor);
          } catch {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
          }
          if (!Number.isInteger(Number(cursor.id))) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
          }
        }
        const db = requireDb();
        const query = input?.query?.trim();
        const rows = await db
          .select()
          .from(browserHistory)
          .where(
            and(
              eq(browserHistory.userId, ctx.session.user.id),
              query
                ? or(
                    ilike(browserHistory.url, `%${query}%`),
                    ilike(browserHistory.title, `%${query}%`),
                  )
                : undefined,
              cursor
                ? or(
                    lt(browserHistory.lastVisitedAt, new Date(cursor.createdAt)),
                    and(
                      eq(browserHistory.lastVisitedAt, new Date(cursor.createdAt)),
                      lt(browserHistory.id, Number(cursor.id)),
                    ),
                  )
                : undefined,
            ),
          )
          .orderBy(desc(browserHistory.lastVisitedAt), desc(browserHistory.id))
          .limit(limit + 1);
        const page = browserHistoryKeysetPage(rows, limit);
        return { items: page.items.map(historyRow), nextCursor: page.nextCursor };
      }),
    add: protectedProcedure
      .input(
        z.object({
          url: urlInput,
          title: z.string().max(512).default(''),
          faviconUrl: z.string().max(2048).nullable().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const userId = ctx.session.user.id;
        const [existing] = await db
          .select()
          .from(browserHistory)
          .where(and(eq(browserHistory.userId, userId), eq(browserHistory.url, input.url)))
          .limit(1);
        if (existing) {
          const [updated] = await db
            .update(browserHistory)
            .set({
              title: input.title || existing.title,
              faviconUrl: input.faviconUrl ?? existing.faviconUrl,
              visitCount: existing.visitCount + 1,
              lastVisitedAt: new Date(),
            })
            .where(eq(browserHistory.id, existing.id))
            .returning();
          return historyRow(updated!);
        }
        const [created] = await db
          .insert(browserHistory)
          .values({
            userId,
            url: input.url,
            title: input.title,
            faviconUrl: input.faviconUrl ?? null,
          })
          .returning();
        // Prune to the newest 5000 entries per user.
        const stale = await db
          .select({ id: browserHistory.id, lastVisitedAt: browserHistory.lastVisitedAt })
          .from(browserHistory)
          .where(eq(browserHistory.userId, userId))
          .orderBy(desc(browserHistory.lastVisitedAt), desc(browserHistory.id))
          .limit(1)
          .offset(5000);
        if (stale[0]) {
          await db
            .delete(browserHistory)
            .where(
              and(
                eq(browserHistory.userId, userId),
                lt(browserHistory.lastVisitedAt, stale[0].lastVisitedAt),
              ),
            );
        }
        return historyRow(created!);
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await db
          .delete(browserHistory)
          .where(
            and(eq(browserHistory.id, input.id), eq(browserHistory.userId, ctx.session.user.id)),
          );
        return { ok: true };
      }),
    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(browserHistory).where(eq(browserHistory.userId, ctx.session.user.id));
      return { ok: true };
    }),
  }),

  bookmarks: t.router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(browserBookmarks)
        .where(eq(browserBookmarks.userId, ctx.session.user.id))
        .orderBy(
          browserBookmarks.sortOrder,
          desc(browserBookmarks.createdAt),
          desc(browserBookmarks.id),
        );
      return rows.map(bookmarkRow);
    }),
    add: protectedProcedure
      .input(
        z.object({
          url: urlInput,
          title: z.string().max(512).default(''),
          faviconUrl: z.string().max(2048).nullable().optional(),
          folder: z.string().max(256).default(''),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const userId = ctx.session.user.id;
        const [existing] = await db
          .select()
          .from(browserBookmarks)
          .where(and(eq(browserBookmarks.userId, userId), eq(browserBookmarks.url, input.url)))
          .limit(1);
        if (existing) return bookmarkRow(existing);
        const [created] = await db
          .insert(browserBookmarks)
          .values({ userId, ...input, faviconUrl: input.faviconUrl ?? null })
          .returning();
        return bookmarkRow(created!);
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number().int(),
          title: z.string().max(512).optional(),
          folder: z.string().max(256).optional(),
          sortOrder: z.number().int().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const { id, ...patch } = input;
        const [updated] = await db
          .update(browserBookmarks)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(eq(browserBookmarks.id, id), eq(browserBookmarks.userId, ctx.session.user.id)))
          .returning();
        if (!updated) throw new TRPCError({ code: 'NOT_FOUND', message: 'Bookmark not found' });
        return bookmarkRow(updated);
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await db
          .delete(browserBookmarks)
          .where(
            and(
              eq(browserBookmarks.id, input.id),
              eq(browserBookmarks.userId, ctx.session.user.id),
            ),
          );
        return { ok: true };
      }),
    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(browserBookmarks).where(eq(browserBookmarks.userId, ctx.session.user.id));
      return { ok: true };
    }),
  }),

  downloads: t.router({
    list: protectedProcedure
      .input(
        z
          .object({
            cursor: z.string().min(1).max(512).optional(),
            limit: z.number().int().min(1).max(200).optional(),
          })
          .optional(),
      )
      .query(async ({ ctx, input }) => {
        // Keyset pagination on (created_at, id) desc (database.md
        // §22): no OFFSET, so concurrent downloads cannot shift a
        // page. Malformed cursors fail closed.
        const limit = input?.limit ?? 200;
        let cursor: ReturnType<typeof decodeKeysetCursor> | null = null;
        if (input?.cursor) {
          try {
            cursor = decodeKeysetCursor(input.cursor);
          } catch {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
          }
          if (!Number.isInteger(Number(cursor.id))) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
          }
        }
        const db = requireDb();
        const rows = await db
          .select()
          .from(browserDownloads)
          .where(
            and(
              eq(browserDownloads.userId, ctx.session.user.id),
              cursor
                ? or(
                    lt(browserDownloads.createdAt, new Date(cursor.createdAt)),
                    and(
                      eq(browserDownloads.createdAt, new Date(cursor.createdAt)),
                      lt(browserDownloads.id, Number(cursor.id)),
                    ),
                  )
                : undefined,
            ),
          )
          .orderBy(desc(browserDownloads.createdAt), desc(browserDownloads.id))
          .limit(limit + 1);
        const page = browserDownloadsKeysetPage(rows, limit);
        return { items: page.items.map(downloadRow), nextCursor: page.nextCursor };
      }),
    create: protectedProcedure
      .input(
        z.object({
          url: urlInput,
          filename: z.string().max(256).optional(),
          adBlock: z.boolean().default(true),
          allowLocalNetwork: z.boolean().default(false),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await downloadToWorkspace(ctx.session.user.id, input.url, input);
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: error instanceof Error ? error.message : 'Download failed',
          });
        }
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await db
          .delete(browserDownloads)
          .where(
            and(
              eq(browserDownloads.id, input.id),
              eq(browserDownloads.userId, ctx.session.user.id),
            ),
          );
        return { ok: true };
      }),
    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(browserDownloads).where(eq(browserDownloads.userId, ctx.session.user.id));
      return { ok: true };
    }),
  }),

  session: t.router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(browserSessions)
        .where(eq(browserSessions.userId, ctx.session.user.id))
        .limit(1);
      if (!row) return { tabs: [], restoreOnLaunch: true, updatedAt: null };
      return {
        tabs: row.tabs as z.infer<typeof tabInput>[],
        restoreOnLaunch: row.restoreOnLaunch,
        updatedAt: row.updatedAt.toISOString(),
      };
    }),
    save: protectedProcedure
      .input(
        z.object({
          tabs: z.array(tabInput).max(100),
          restoreOnLaunch: z.boolean().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        // Private tabs are never persisted, even if a client sends them.
        const tabs = input.tabs.filter(
          (tab) => !tab.private && tab.url && tab.url !== 'about:newtab',
        );
        const updatedAt = new Date();
        await db
          .insert(browserSessions)
          .values({
            userId: ctx.session.user.id,
            tabs,
            restoreOnLaunch: input.restoreOnLaunch ?? true,
            updatedAt,
          })
          .onConflictDoUpdate({
            target: browserSessions.userId,
            set: {
              tabs,
              ...(input.restoreOnLaunch !== undefined
                ? { restoreOnLaunch: input.restoreOnLaunch }
                : {}),
              updatedAt,
            },
          });
        return { tabs, updatedAt: updatedAt.toISOString() };
      }),
    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(browserSessions).where(eq(browserSessions.userId, ctx.session.user.id));
      return { ok: true };
    }),
  }),

  /** Clear browsing data server-side (history/bookmarks/downloads/session). */
  clearData: protectedProcedure
    .input(
      z.object({
        history: z.boolean().default(false),
        bookmarks: z.boolean().default(false),
        downloads: z.boolean().default(false),
        session: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      if (input.history) await db.delete(browserHistory).where(eq(browserHistory.userId, userId));
      if (input.bookmarks)
        await db.delete(browserBookmarks).where(eq(browserBookmarks.userId, userId));
      if (input.downloads)
        await db.delete(browserDownloads).where(eq(browserDownloads.userId, userId));
      if (input.session) await db.delete(browserSessions).where(eq(browserSessions.userId, userId));
      return { ok: true };
    }),
});
