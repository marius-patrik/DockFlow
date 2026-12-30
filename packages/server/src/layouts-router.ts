import { canonicalJson } from '@dockflow/client/lib/save-queue/canonical-json';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { jsonObjectInput } from './bounded-json';
import { readValidatedPayload } from './db/read-validated-payload';
import { DEFAULT_LAYOUT_NAME, layouts } from './db/schema';
import { CURRENT_PAYLOAD_SCHEMA_VERSION } from './db/schema-version';
import { workspaceMembers } from './db/workspace-schema';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';

const MAX_LAYOUT_BYTES = 512 * 1024;
const layoutNameInput = z.string().trim().min(1).max(120);

/**
 * Named layouts (database.md §1, PLAN row 20): one row per named
 * Dockview arrangement. `get`/`save` without a name address the
 * `Default` row — the shell sync contract from the one-blob era —
 * and with a name/id address that layout. Names are unique per
 * account case-insensitively (DB unique index); saves run under a
 * per-(account, name) advisory lock so the base-version check and
 * the write are atomic. Every procedure auto-projects as MCP.
 */
export const layoutsRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select({
        id: layouts.id,
        name: layouts.name,
        workspaceId: layouts.workspaceId,
        version: layouts.version,
        createdAt: layouts.createdAt,
        updatedAt: layouts.updatedAt,
      })
      .from(layouts)
      .where(eq(layouts.userId, ctx.session.user.id))
      .orderBy(asc(layouts.name));
    return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }),
  get: protectedProcedure
    .input(
      z.object({ name: layoutNameInput.optional(), id: z.string().uuid().optional() }).optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(layouts)
        .where(
          and(
            eq(layouts.userId, ctx.session.user.id),
            input?.id
              ? eq(layouts.id, input.id)
              : sql`lower(${layouts.name}) = lower(${input?.name ?? DEFAULT_LAYOUT_NAME})`,
          ),
        )
        .limit(1);
      if (!row) return { id: null, name: null, data: null, updatedAt: null, version: null };
      return {
        id: row.id,
        name: row.name,
        data: readValidatedPayload(
          'layouts',
          row.schemaVersion,
          row.state,
          jsonObjectInput,
        ) as unknown,
        updatedAt: row.updatedAt.toISOString(),
        version: row.version,
      };
    }),
  save: protectedProcedure
    .input(
      z.object({
        data: jsonObjectWithinBytes(MAX_LAYOUT_BYTES),
        name: layoutNameInput.optional(),
        workspaceId: z.string().uuid().optional(),
        baseUpdatedAt: z.string().max(64).optional(),
        /** §10 optimistic-concurrency base; conflicts when stale. */
        baseVersion: z.number().int().min(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      const name = input.name ?? DEFAULT_LAYOUT_NAME;
      if (input.workspaceId) {
        const [member] = await db
          .select({ role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, input.workspaceId),
              eq(workspaceMembers.userId, userId),
            ),
          )
          .limit(1);
        if (!member)
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Workspace access required' });
      }
      return db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`dockflow-layout:${userId}:${name.toLowerCase()}`}))`,
        );
        const [row] = await tx
          .select()
          .from(layouts)
          .where(and(eq(layouts.userId, userId), sql`lower(${layouts.name}) = lower(${name})`))
          .limit(1);
        // A layout written by a newer build is never overwritten.
        const stored = row
          ? readValidatedPayload('layouts', row.schemaVersion, row.state, jsonObjectInput)
          : null;
        // Idempotent re-save: return the existing version without
        // writing, so no other client's base goes stale.
        if (row && canonicalJson(stored) === canonicalJson(input.data)) {
          return {
            id: row.id,
            name: row.name,
            updatedAt: row.updatedAt.toISOString(),
            version: row.version,
            conflict: null,
          };
        }
        // Stale base is a sync outcome, not an HTTP error: return
        // the server copy for the keep-mine/use-server choice.
        if (
          row &&
          ((input.baseUpdatedAt &&
            row.updatedAt.getTime() > new Date(input.baseUpdatedAt).getTime()) ||
            (input.baseVersion !== undefined && row.version !== input.baseVersion))
        ) {
          return {
            id: row.id,
            name: row.name,
            updatedAt: row.updatedAt.toISOString(),
            version: row.version,
            conflict: {
              data: stored as unknown,
              updatedAt: row.updatedAt.toISOString(),
              version: row.version,
            },
          };
        }
        const updatedAt = new Date();
        if (!row) {
          const [inserted] = await tx
            .insert(layouts)
            .values({
              userId,
              name,
              state: input.data,
              schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
              ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
              updatedAt,
            })
            .returning({ id: layouts.id, version: layouts.version });
          if (!inserted) throw new Error('layout insert returned no row');
          return {
            id: inserted.id,
            name,
            updatedAt: updatedAt.toISOString(),
            version: inserted.version,
            conflict: null,
          };
        }
        const [saved] = await tx
          .update(layouts)
          .set({
            state: input.data,
            schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
            ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
            updatedAt,
            version: sql`${layouts.version} + 1`,
          })
          .where(eq(layouts.id, row.id))
          .returning({ version: layouts.version });
        if (!saved) throw new Error('layout update returned no row');
        return {
          id: row.id,
          name: row.name,
          updatedAt: updatedAt.toISOString(),
          version: saved.version,
          conflict: null,
        };
      });
    }),
  rename: protectedProcedure
    .input(z.object({ id: z.string().uuid(), name: layoutNameInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      const [row] = await db
        .select({ id: layouts.id, name: layouts.name })
        .from(layouts)
        .where(and(eq(layouts.id, input.id), eq(layouts.userId, userId)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layout not found' });
      if (row.name.toLowerCase() === DEFAULT_LAYOUT_NAME.toLowerCase()) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'The Default layout cannot be renamed',
        });
      }
      if (input.name.toLowerCase() === DEFAULT_LAYOUT_NAME.toLowerCase()) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Default is reserved for the shell layout',
        });
      }
      const [taken] = await db
        .select({ id: layouts.id })
        .from(layouts)
        .where(and(eq(layouts.userId, userId), sql`lower(${layouts.name}) = lower(${input.name})`))
        .limit(1);
      if (taken && taken.id !== row.id) {
        throw new TRPCError({ code: 'CONFLICT', message: `Layout "${input.name}" already exists` });
      }
      await db
        .update(layouts)
        .set({ name: input.name, version: sql`${layouts.version} + 1` })
        .where(eq(layouts.id, row.id));
      return { id: row.id, name: input.name };
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select({ id: layouts.id, name: layouts.name })
        .from(layouts)
        .where(and(eq(layouts.id, input.id), eq(layouts.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layout not found' });
      if (row.name.toLowerCase() === DEFAULT_LAYOUT_NAME.toLowerCase()) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'The Default layout cannot be deleted',
        });
      }
      await db.delete(layouts).where(eq(layouts.id, row.id));
      return { id: row.id, name: row.name, deleted: true };
    }),
});
