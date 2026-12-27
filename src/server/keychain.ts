import { TRPCError } from '@trpc/server';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { keychainItems, keychainVaults } from '../db/keychain-schema';
import { fetchUpstream } from './fetch-upstream';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Keychain tRPC router. Zero-knowledge: every procedure is owner-scoped
 * (`userId` from the session, never from input) and only ciphertext +
 * plaintext list metadata cross the wire. The HIBP procedure is a
 * k-anonymity proxy: only a 5-char SHA-1 prefix reaches
 * api.pwnedpasswords.com, the suffix comparison happens client-side.
 */

const MAX_PAYLOAD_BYTES = 256 * 1024;
const MAX_BULK_ITEMS = 2000;

const base64Input = z
  .string()
  .min(1)
  .max(MAX_PAYLOAD_BYTES)
  .regex(/^[A-Za-z0-9+/=]+$/, 'Expected base64');
const idInput = z.string().uuid();
const itemTypeInput = z.enum(['login', 'passkey', 'otp', 'card', 'identity', 'note', 'key']);
const kdfParamsInput = z.object({
  algorithm: z.literal('argon2id'),
  t: z.number().int().min(1).max(10),
  m: z
    .number()
    .int()
    .min(8 * 1024)
    .max(1024 * 1024),
  p: z.number().int().min(1).max(8),
  dkLen: z.literal(32),
  version: z.literal(1),
});

const itemFields = {
  type: itemTypeInput,
  title: z.string().max(500),
  username: z.string().max(500),
  urls: z.array(z.string().max(2048)).max(20),
  folder: z.string().max(200),
  tags: z.array(z.string().max(100)).max(50),
  favourite: z.boolean(),
  encryptedPayload: base64Input,
};

function vaultToClient(row: typeof keychainVaults.$inferSelect) {
  return {
    id: row.id,
    kdfSalt: row.kdfSalt,
    kdfParams: row.kdfParams as z.infer<typeof kdfParamsInput>,
    wrappedKey: row.wrappedKey,
    recoverySalt: row.recoverySalt,
    recoveryWrappedKey: row.recoveryWrappedKey,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function itemToClient(row: typeof keychainItems.$inferSelect) {
  return {
    id: row.id,
    vaultId: row.vaultId,
    type: row.type as z.infer<typeof itemTypeInput>,
    title: row.title,
    username: row.username,
    urls: (row.urls as string[]) ?? [],
    folder: row.folder,
    tags: (row.tags as string[]) ?? [],
    favourite: row.favourite,
    encryptedPayload: row.encryptedPayload,
    trashedAt: row.trashedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function ownVault(db: ReturnType<typeof requireDb>, userId: string) {
  const [row] = await db
    .select()
    .from(keychainVaults)
    .where(eq(keychainVaults.userId, userId))
    .limit(1);
  return row ?? null;
}

async function requireOwnVault(db: ReturnType<typeof requireDb>, userId: string) {
  const vault = await ownVault(db, userId);
  if (!vault) throw new TRPCError({ code: 'NOT_FOUND', message: 'No vault for this account' });
  return vault;
}

// Naive per-user HIBP rate limit (the upstream API is free but shared).
const hibpHits = new Map<string, number[]>();
function checkHibpRateLimit(userId: string) {
  const now = Date.now();
  const hits = (hibpHits.get(userId) ?? []).filter((at) => now - at < 60_000);
  if (hits.length >= 60) {
    throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Breach check rate limit' });
  }
  hits.push(now);
  hibpHits.set(userId, hits);
}

export const keychainRouter = t.router({
  vault: t.router({
    /** The caller's vault envelope, or null when none exists yet. */
    get: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const vault = await ownVault(db, ctx.session.user.id);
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
        if (await ownVault(db, ctx.session.user.id)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'Vault already exists' });
        }
        const [row] = await db
          .insert(keychainVaults)
          .values({ ...input, userId: ctx.session.user.id })
          .returning();
        return vaultToClient(row);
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
          .where(
            and(eq(keychainVaults.id, vault.id), eq(keychainVaults.userId, ctx.session.user.id)),
          )
          .returning();
        return vaultToClient(row);
      }),
    /** Delete the vault and (cascade) every item. Irreversible. */
    delete: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(keychainVaults).where(eq(keychainVaults.userId, ctx.session.user.id));
      return { deleted: true };
    }),
  }),

  items: t.router({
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
        return itemToClient(row);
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
    restore: protectedProcedure
      .input(z.object({ id: idInput }))
      .mutation(async ({ ctx, input }) => {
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
        .where(
          and(eq(keychainItems.userId, ctx.session.user.id), isNotNull(keychainItems.trashedAt)),
        )
        .returning({ id: keychainItems.id });
      return { deleted: deleted.length };
    }),
  }),

  hibp: t.router({
    /**
     * HIBP range proxy. Input is exactly the 5-char SHA-1 prefix; the
     * response body (suffix:count lines, padded) is returned verbatim for
     * client-side suffix matching.
     */
    range: protectedProcedure
      .input(z.object({ prefix: z.string().regex(/^[0-9A-F]{5}$/) }))
      .query(async ({ ctx, input }) => {
        checkHibpRateLimit(ctx.session.user.id);
        let result: Awaited<ReturnType<typeof fetchUpstream>>;
        try {
          result = await fetchUpstream(`https://api.pwnedpasswords.com/range/${input.prefix}`, {
            headers: [
              ['add-padding', 'true'],
              ['user-agent', 'Dockflow-Keychain'],
            ],
            maxBytes: 4 * 1024 * 1024,
            timeoutMs: 15_000,
          });
        } catch {
          throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Breach database unreachable' });
        }
        if (result.status < 200 || result.status >= 300) {
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: `Breach database returned ${result.status}`,
          });
        }
        return { body: Buffer.from(result.body).toString('utf8') };
      }),
  }),
});
