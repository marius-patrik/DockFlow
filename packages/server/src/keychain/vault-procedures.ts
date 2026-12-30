import { keychainVaults } from '@dockflow/client/db/keychain-schema';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { findOwnVault } from './find-own-vault';
import { base64Input, idInput, kdfParamsInput } from './keychain-inputs';
import { requireOwnVault } from './require-own-vault';
import { vaultToClient } from './vault-to-client';

export const vaultProcedures = t.router({
  /** The caller's vault envelope, or null when none exists yet. */
  get: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const vault = await findOwnVault(db, ctx.session.user.id);
    return vault ? vaultToClient(vault) : null;
  }),
  create: protectedProcedure
    .input(
      z.object({
        id: idInput,
        kdfSalt: base64Input,
        kdfParams: kdfParamsInput,
        wrappedKey: base64Input,
        recoverySalt: base64Input,
        recoveryWrappedKey: base64Input,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      if (await findOwnVault(db, ctx.session.user.id)) {
        throw new TRPCError({ code: 'CONFLICT', message: 'Vault already exists' });
      }
      const [row] = await db
        .insert(keychainVaults)
        .values({ ...input, userId: ctx.session.user.id })
        .returning();
      return vaultToClient(row!);
    }),
  /** Re-wrap after password change / recovery rotation. */
  updateWrapped: protectedProcedure
    .input(
      z.object({
        kdfSalt: base64Input.optional(),
        kdfParams: kdfParamsInput.optional(),
        wrappedKey: base64Input.optional(),
        recoverySalt: base64Input.optional(),
        recoveryWrappedKey: base64Input.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const vault = await requireOwnVault(db, ctx.session.user.id);
      const [row] = await db
        .update(keychainVaults)
        .set({ ...input, updatedAt: new Date() })
        .where(and(eq(keychainVaults.id, vault.id), eq(keychainVaults.userId, ctx.session.user.id)))
        .returning();
      return vaultToClient(row!);
    }),
  /** Delete the vault and (cascade) every item. Irreversible. */
  delete: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    await db.delete(keychainVaults).where(eq(keychainVaults.userId, ctx.session.user.id));
    return { deleted: true };
  }),
});
