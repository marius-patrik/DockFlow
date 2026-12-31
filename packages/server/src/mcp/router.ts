import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, isNull, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { mcpTokens } from '../db/mcp-token-schema';
import { oauthClients, oauthGrants } from '../db/oauth-grant-schema';
import { workspaceMembers, workspaces } from '../db/workspace-schema';
import { decodeKeysetCursor } from '../decode-keyset-cursor';
import { encodeKeysetCursor } from '../encode-keyset-cursor';
import { revokeGrant } from '../oauth/handle-oauth-request';
import { protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { setRlsUserId } from '../workspace-rls';
import { writeAuditAndOutbox } from '../write-audit-and-outbox';
import { ackUiCommand } from './ack-ui-command';
import { createMcpTokenSecret } from './create-mcp-token-secret';
import { hashMcpToken } from './hash-mcp-token';
import { mcpBearerConfigured } from './mcp-bearer-configured';
import { mcpTokenPrefix } from './mcp-token-prefix';
import { DEFAULT_MCP_TOKEN_SCOPES, normalizeMcpTokenScopes } from './normalize-mcp-token-scopes';
import { pendingUiCommands } from './pending-ui-commands';
import { validateMcpTokenName } from './validate-mcp-token-name';

/**
 * tRPC plumbing for the MCP feature: the client polls queued UI
 * commands here, and accounts manage their own per-user MCP tokens
 * (TODO 102 — a token acts as its owning account only). Token
 * creation/revocation are gated MCP tools (classify-tool.ts).
 */
/** Only interactive sessions mint/revoke tokens (database.md §22):
 *  a token session must never widen or replace its own access. */
function requireInteractiveSession(sessionId: string): void {
  if (sessionId.startsWith('mcp-token:') || sessionId === 'mcp-bearer') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'MCP tokens can only be minted or revoked from an interactive session',
    });
  }
}

export const mcpRouter = t.router({
  status: protectedProcedure.query(() => ({
    endpoint: '/api/mcp',
    bearerConfigured: mcpBearerConfigured(),
  })),
  listTokens: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (created_at, id) desc (database.md
      // §22): no OFFSET, so concurrent mints cannot shift a page.
      const limit = input?.limit ?? 50;
      const cursor = input?.cursor ? decodeKeysetCursor(input.cursor) : null;
      const db = requireDb();
      const rows = await db
        .select()
        .from(mcpTokens)
        .where(
          and(
            eq(mcpTokens.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(mcpTokens.createdAt, new Date(cursor.createdAt)),
                  and(
                    eq(mcpTokens.createdAt, new Date(cursor.createdAt)),
                    lt(mcpTokens.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(mcpTokens.createdAt), desc(mcpTokens.id))
        .limit(limit + 1);
      const page = rows.slice(0, limit);
      const last = page[page.length - 1];
      return {
        items: page.map((row) => ({
          id: row.id,
          name: row.name,
          prefix: row.prefix,
          scopes: normalizeMcpTokenScopes(row.scopes),
          workspaceId: row.workspaceId,
          workspaceRole: row.workspaceRole,
          createdAt: row.createdAt,
          lastUsedAt: row.lastUsedAt,
          expiresAt: row.expiresAt,
          revokedAt: row.revokedAt,
        })),
        nextCursor:
          rows.length > limit && last
            ? encodeKeysetCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
            : null,
      };
    }),
  createToken: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80),
        expiresInDays: z.number().int().min(1).max(3650).optional(),
        scopes: z
          .array(z.enum(['read', 'write', 'delete']))
          .min(1)
          .max(3)
          .optional(),
        // Optional workspace binding (§22): the token then only
        // reaches this workspace and dies with the membership.
        workspaceId: z.string().uuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requireInteractiveSession(ctx.session.session.id);
      const name = validateMcpTokenName(input.name);
      const scopes = normalizeMcpTokenScopes(input.scopes ?? DEFAULT_MCP_TOKEN_SCOPES);
      const secret = createMcpTokenSecret();
      const id = randomUUID();
      const expiresAt = input.expiresInDays
        ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
        : null;
      const db = requireDb();
      const workspaceId = input.workspaceId ?? null;
      let workspaceRole: string | null = null;
      await db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        if (workspaceId) {
          // Binding snapshots the live membership role; minting a
          // token for a workspace the account does not belong to
          // (or a deleted one) is refused, never stored unbound.
          const [membership] = await tx
            .select({ role: workspaceMembers.role })
            .from(workspaceMembers)
            .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
            .where(
              and(
                eq(workspaceMembers.workspaceId, workspaceId),
                eq(workspaceMembers.userId, ctx.session.user.id),
                isNull(workspaces.deletedAt),
              ),
            )
            .limit(1);
          if (!membership) {
            throw new TRPCError({
              code: 'FORBIDDEN',
              message: 'Cannot bind an MCP token to a workspace you are not a member of',
            });
          }
          workspaceRole = membership.role;
        }
        await tx.insert(mcpTokens).values({
          id,
          userId: ctx.session.user.id,
          name,
          tokenHash: hashMcpToken(secret),
          prefix: mcpTokenPrefix(secret),
          scopes,
          workspaceId,
          workspaceRole,
          expiresAt,
        });
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'mcp.token.created',
          entityType: 'mcp_token',
          entityId: id,
          workspaceId,
          metadata: { name, prefix: mcpTokenPrefix(secret), scopes, workspaceId, workspaceRole },
          topic: 'mcp.token.changed',
          payload: { tokenId: id, change: 'created' },
        });
      });
      // The secret is returned exactly once; only its hash is stored.
      return {
        id,
        name,
        prefix: mcpTokenPrefix(secret),
        scopes,
        workspaceId,
        workspaceRole,
        expiresAt,
        secret,
      };
    }),
  revokeToken: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      requireInteractiveSession(ctx.session.session.id);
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
  listGrants: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // OAuth grants (database.md §22), keyset on (created_at, id)
      // desc like listTokens; only the caller's own grants.
      const limit = input?.limit ?? 50;
      const cursor = input?.cursor ? decodeKeysetCursor(input.cursor) : null;
      const db = requireDb();
      const rows = await db
        .select({
          id: oauthGrants.id,
          clientId: oauthGrants.clientId,
          clientName: oauthClients.name,
          workspaceId: oauthGrants.workspaceId,
          workspaceName: workspaces.name,
          workspaceRole: oauthGrants.workspaceRole,
          scopes: oauthGrants.scopes,
          createdAt: oauthGrants.createdAt,
          lastUsedAt: oauthGrants.lastUsedAt,
          revokedAt: oauthGrants.revokedAt,
        })
        .from(oauthGrants)
        .innerJoin(oauthClients, eq(oauthClients.id, oauthGrants.clientId))
        .innerJoin(workspaces, eq(workspaces.id, oauthGrants.workspaceId))
        .where(
          and(
            eq(oauthGrants.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(oauthGrants.createdAt, new Date(cursor.createdAt)),
                  and(
                    eq(oauthGrants.createdAt, new Date(cursor.createdAt)),
                    lt(oauthGrants.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(oauthGrants.createdAt), desc(oauthGrants.id))
        .limit(limit + 1);
      const page = rows.slice(0, limit);
      const last = page[page.length - 1];
      return {
        items: page.map((row) => ({
          ...row,
          scopes: normalizeMcpTokenScopes(row.scopes),
        })),
        nextCursor:
          rows.length > limit && last
            ? encodeKeysetCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
            : null,
      };
    }),
  revokeGrant: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      requireInteractiveSession(ctx.session.session.id);
      const db = requireDb();
      return db.transaction(async (tx) => {
        const [grant] = await tx
          .select({ id: oauthGrants.id, revokedAt: oauthGrants.revokedAt })
          .from(oauthGrants)
          .where(and(eq(oauthGrants.id, input.id), eq(oauthGrants.userId, ctx.session.user.id)))
          .limit(1);
        if (!grant || grant.revokedAt) return { revoked: false };
        await revokeGrant(tx, grant.id);
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'oauth.grant.revoked',
          entityType: 'oauth_grant',
          entityId: grant.id,
          topic: 'oauth.grant.changed',
          payload: { grantId: grant.id, change: 'revoked' },
        });
        return { revoked: true };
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
