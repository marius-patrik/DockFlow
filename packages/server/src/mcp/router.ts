import { randomUUID } from 'node:crypto';
import { mcpTokens } from '@dockflow/client/db/mcp-token-schema';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { writeAuditAndOutbox } from '../audit-outbox';
import { protectedProcedure, requireDb, t } from '../procedure';
import { mcpBearerConfigured } from './owner-session';
import {
  createMcpTokenSecret,
  hashMcpToken,
  mcpTokenPrefix,
  validateMcpTokenName,
} from './token-secret';
import { ackUiCommand, pendingUiCommands } from './ui-command-queue';

/**
 * tRPC plumbing for the MCP feature: the client polls queued UI
 * commands here, and accounts manage their own per-user MCP tokens
 * (TODO 102 — a token acts as its owning account only). Token
 * creation/revocation are gated MCP tools (classify-tool.ts).
 */
export const mcpRouter = t.router({
  status: protectedProcedure.query(() => ({
    endpoint: '/api/mcp',
    bearerConfigured: mcpBearerConfigured(),
  })),
  listTokens: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(mcpTokens)
      .where(eq(mcpTokens.userId, ctx.session.user.id))
      .orderBy(desc(mcpTokens.createdAt), desc(mcpTokens.id));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      prefix: row.prefix,
      createdAt: row.createdAt,
      lastUsedAt: row.lastUsedAt,
      expiresAt: row.expiresAt,
      revokedAt: row.revokedAt,
    }));
  }),
  createToken: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80),
        expiresInDays: z.number().int().min(1).max(3650).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const name = validateMcpTokenName(input.name);
      const secret = createMcpTokenSecret();
      const id = randomUUID();
      const expiresAt = input.expiresInDays
        ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
        : null;
      const db = requireDb();
      await db.transaction(async (tx) => {
        await tx.insert(mcpTokens).values({
          id,
          userId: ctx.session.user.id,
          name,
          tokenHash: hashMcpToken(secret),
          prefix: mcpTokenPrefix(secret),
          expiresAt,
        });
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'mcp.token.created',
          entityType: 'mcp_token',
          entityId: id,
          metadata: { name, prefix: mcpTokenPrefix(secret) },
          topic: 'mcp.token.changed',
          payload: { tokenId: id, change: 'created' },
        });
      });
      // The secret is returned exactly once; only its hash is stored.
      return { id, name, prefix: mcpTokenPrefix(secret), expiresAt, secret };
    }),
  revokeToken: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return db.transaction(async (tx) => {
        const updated = await tx
          .update(mcpTokens)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(mcpTokens.id, input.id),
              eq(mcpTokens.userId, ctx.session.user.id),
              isNull(mcpTokens.revokedAt),
            ),
          )
          .returning({ id: mcpTokens.id });
        if (updated.length > 0) {
          await writeAuditAndOutbox(tx, {
            userId: ctx.session.user.id,
            actorType: 'user',
            actorId: ctx.session.user.id,
            action: 'mcp.token.revoked',
            entityType: 'mcp_token',
            entityId: input.id,
            topic: 'mcp.token.changed',
            payload: { tokenId: input.id, change: 'revoked' },
          });
        }
        return { revoked: updated.length > 0 };
      });
    }),
  pendingUiCommands: protectedProcedure.query(({ ctx }) =>
    pendingUiCommands(ctx.session.user.id).map((command) => ({
      id: command.id,
      kind: command.kind,
      target: command.target,
    })),
  ),
  ackUiCommand: protectedProcedure
    .input(z.object({ id: z.string().uuid(), result: z.string().max(500) }))
    .mutation(({ ctx, input }) => ({
      acked: ackUiCommand(ctx.session.user.id, input.id, input.result),
    })),
});
