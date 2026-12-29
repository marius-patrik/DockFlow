import { userSettings } from '@dockflow/client/db/schema';
import {
  assertReadableSchemaVersion,
  CURRENT_PAYLOAD_SCHEMA_VERSION,
  readVersionedObjectPayload,
} from '@dockflow/client/db/schema-version';
import { TRPCError } from '@trpc/server';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { isMachineOwner } from './assistant';
import { jsonObjectWithinBytes } from './bounded-json';
import { notifyPayload } from './notify-payload';
import { ensurePersonalWorkspaceId } from './personal-workspace';
import { protectedProcedure, requireDb, t } from './procedure';
import { settingsCache, settingsCacheKey } from './settings-cache';

const MAX_SETTINGS_BYTES = 256 * 1024;

/**
 * Per-user settings values. The client renders the form dynamically from
 * `settings.yaml` (project root) and stores flat key/value JSON here; the
 * server treats it as an opaque object, like layouts.
 */
export const settingsRouter = t.router({
  get: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    // Cache-aside (database.md §17): delete-on-write in save below,
    // TTL backstop, key carries tenant + personal workspace segment
    // (workspace_id backfill, row 27) so a workspace prefix
    // invalidation reaches it and no key crosses a workspace boundary.
    const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
    return settingsCache.get(settingsCacheKey(ctx.session.user.id, workspaceId), async () => {
      const [row] = await db
        .select()
        .from(userSettings)
        .where(eq(userSettings.userId, ctx.session.user.id))
        .limit(1);
      if (!row) return { data: null, updatedAt: null };
      return {
        data: readVersionedObjectPayload('user_settings', row.schemaVersion, row.data),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }),
  save: protectedProcedure
    .input(
      z.object({
        data: jsonObjectWithinBytes(MAX_SETTINGS_BYTES),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (Buffer.byteLength(JSON.stringify(input.data), 'utf8') > MAX_SETTINGS_BYTES) {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Settings data exceeds 256 KB',
        });
      }
      const db = requireDb();
      const [stored] = await db
        .select({ schemaVersion: userSettings.schemaVersion, updatedAt: userSettings.updatedAt })
        .from(userSettings)
        .where(eq(userSettings.userId, ctx.session.user.id))
        .limit(1);
      if (input.baseUpdatedAt) {
        assertWriteBaseCurrent(input.baseUpdatedAt, stored?.updatedAt);
      }
      // Settings written by a newer build are never overwritten by
      // this one (schema_version read contract, #295).
      if (stored) assertReadableSchemaVersion('user_settings', stored.schemaVersion);
      // Server-protected key: revealing app-internal DB tables is an
      // owner-only capability (see database.ts). Non-owner saves have
      // the key stripped so the stored value can never claim otherwise.
      const data = Object.fromEntries(Object.entries(input.data));
      if (
        data['database.showInternalTables'] === true &&
        !(await isMachineOwner(ctx.session.user))
      ) {
        delete data['database.showInternalTables'];
      }
      const updatedAt = new Date();
      await db
        .insert(userSettings)
        .values({
          userId: ctx.session.user.id,
          data,
          schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
          updatedAt,
        })
        .onConflictDoUpdate({
          target: userSettings.userId,
          set: { data, schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION, updatedAt },
        });
      const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
      const key = settingsCacheKey(ctx.session.user.id, workspaceId);
      settingsCache.invalidate(key);
      // Cross-instance invalidation poke (§17/§22); TTL bounds
      // staleness if the poke is missed.
      await db
        .execute(sql`select pg_notify('dockflow_cache_invalidate', ${notifyPayload(key)})`)
        .catch((error: unknown) => {
          console.error('[cache] invalidation notify failed:', error);
        });
      return { updatedAt: updatedAt.toISOString() };
    }),
});
