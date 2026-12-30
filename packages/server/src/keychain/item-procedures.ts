import { keychainItems } from '@dockflow/client/db/keychain-schema';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, isNotNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure, requireDb, t } from '../procedure';
import { decodeKeychainItemCursor } from './decode-keychain-item-cursor';
import { itemToClient } from './item-to-client';
import { idInput, itemFields, MAX_BULK_ITEMS } from './keychain-inputs';
import { keychainItemsKeysetPage } from './keychain-items-keyset-page';
import { requireOwnVault } from './require-own-vault';

export const itemProcedures = t.router({
  list: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(2048).optional(),
          limit: z.number().int().min(1).max(500).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (title, id) asc (database.md §22): no
      // OFFSET, so concurrent item creation cannot shift a page.
      // Malformed cursors fail closed.
      const limit = input?.limit ?? 200;
      let cursor: ReturnType<typeof decodeKeychainItemCursor> | null = null;
      if (input?.cursor) {
        try {
          cursor = decodeKeychainItemCursor(input.cursor);
        } catch {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
        }
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(keychainItems)
        .where(
          and(
            eq(keychainItems.userId, ctx.session.user.id),
            cursor
              ? or(
                  gt(keychainItems.title, cursor.title),
                  and(eq(keychainItems.title, cursor.title), gt(keychainItems.id, cursor.id)),
                )
              : undefined,
          ),
        )
        .orderBy(asc(keychainItems.title), asc(keychainItems.id))
        .limit(limit + 1);
      const page = keychainItemsKeysetPage(rows, limit);
      return { items: page.items.map(itemToClient), nextCursor: page.nextCursor };
    }),
  create: protectedProcedure
    .input(z.object({ id: idInput, ...itemFields }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const vault = await requireOwnVault(db, ctx.session.user.id);
      const [row] = await db
        .insert(keychainItems)
        .values({ ...input, vaultId: vault.id, userId: ctx.session.user.id })
        .returning();
      return itemToClient(row!);
    }),
  /** Bulk insert for imports; all-or-nothing in one transaction. */
  bulkCreate: protectedProcedure
    .input(
      z.object({ items: z.array(z.object({ id: idInput, ...itemFields })).max(MAX_BULK_ITEMS) }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const vault = await requireOwnVault(db, ctx.session.user.id);
      if (input.items.length === 0) return { created: 0 };
      await db.transaction(async (tx) => {
        await tx.insert(keychainItems).values(
          input.items.map((item) => ({
            ...item,
            vaultId: vault.id,
            userId: ctx.session.user.id,
          })),
        );
      });
      return { created: input.items.length };
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: idInput,
        title: itemFields.title.optional(),
        username: itemFields.username.optional(),
        urls: itemFields.urls.optional(),
        folder: itemFields.folder.optional(),
        tags: itemFields.tags.optional(),
        favourite: itemFields.favourite.optional(),
        encryptedPayload: itemFields.encryptedPayload.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const { id, ...patch } = input;
      const [row] = await db
        .update(keychainItems)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(keychainItems.id, id), eq(keychainItems.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found' });
      return itemToClient(row);
    }),
  trash: protectedProcedure.input(z.object({ id: idInput })).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const [row] = await db
      .update(keychainItems)
      .set({ trashedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(keychainItems.id, input.id), eq(keychainItems.userId, ctx.session.user.id)))
      .returning();
    if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found' });
    return itemToClient(row);
  }),
  restore: protectedProcedure.input(z.object({ id: idInput })).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const [row] = await db
      .update(keychainItems)
      .set({ trashedAt: null, updatedAt: new Date() })
      .where(and(eq(keychainItems.id, input.id), eq(keychainItems.userId, ctx.session.user.id)))
      .returning();
    if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found' });
    return itemToClient(row);
  }),
  deleteForever: protectedProcedure
    .input(z.object({ id: idInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const deleted = await db
        .delete(keychainItems)
        .where(and(eq(keychainItems.id, input.id), eq(keychainItems.userId, ctx.session.user.id)))
        .returning({ id: keychainItems.id });
      if (deleted.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found' });
      }
      return { deleted: true };
    }),
  emptyTrash: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    const deleted = await db
      .delete(keychainItems)
      .where(and(eq(keychainItems.userId, ctx.session.user.id), isNotNull(keychainItems.trashedAt)))
      .returning({ id: keychainItems.id });
    return { deleted: deleted.length };
  }),
});
