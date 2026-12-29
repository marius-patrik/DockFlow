import { keychainItems } from '@dockflow/client/db/keychain-schema';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure, requireDb, t } from '../procedure';
import { itemToClient } from './item-to-client';
import { idInput, itemFields, MAX_BULK_ITEMS } from './keychain-inputs';
import { requireOwnVault } from './require-own-vault';

export const itemProcedures = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(keychainItems)
      .where(eq(keychainItems.userId, ctx.session.user.id))
      .orderBy(asc(keychainItems.title));
    return rows.map(itemToClient);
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
