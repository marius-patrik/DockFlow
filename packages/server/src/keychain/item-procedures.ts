import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, isNotNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { keychainItems } from '../db/keychain-schema';
import { decodeKeychainItemCursor } from '../decode-keychain-item-cursor';
import { keychainItemKeysetPage } from '../keychain-item-keyset-page';
import { KEYSET_PAGE_DEFAULT, KEYSET_PAGE_MAX } from '../keyset-list-input';
import { protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { itemToClient } from './item-to-client';
import { idInput, itemFields, MAX_BULK_ITEMS } from './keychain-inputs';
import { requireOwnVault } from './require-own-vault';

export const itemProcedures = t.router({
  /**
   * Keyset-paged in `(title, id)` asc (database.md §22): the
   * title order this list already used, id breaking equal-title
   * ties. Owner filter (trashed rows included, as before — the
   * panel splits trash client-side) and tuple resume are in
   * the SQL WHERE before the `limit + 1` probe. Item shape is
   * unchanged: ciphertext payload only, exactly as before.
   * The cursor bound is wider than the shared keyset input
   * because it carries a title (up to 500 chars).
   */
  list: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(4096).optional(),
          limit: z.number().int().min(1).max(KEYSET_PAGE_MAX).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const cursor = decodeKeychainItemCursor(input?.cursor);
      const limit = input?.limit ?? KEYSET_PAGE_DEFAULT;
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
      const page = keychainItemKeysetPage(rows, limit);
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
