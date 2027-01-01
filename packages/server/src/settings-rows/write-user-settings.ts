import { and, eq, inArray, sql } from 'drizzle-orm';
import { userSettings } from '../db/schema';
import { assertReadableSchemaVersion, CURRENT_PAYLOAD_SCHEMA_VERSION } from '../db/schema-version';
import type { requireDb } from '../require-db';
import { type AssembledSettings, assembleSettingsObject } from './assemble-settings-object';
import { diffSettingsObject } from './diff-settings-object';
import { SETTINGS_VERSION_KEY } from './settings-version-key';

type Db = ReturnType<typeof requireDb>;

export interface WriteSettingsOptions {
  baseVersion?: number | undefined;
  baseUpdatedAt?: string | undefined;
}

/**
 * A stale-base save is a sync outcome, not an HTTP error (mirrors
 * `layouts.save`): the stored record travels back as data so the
 * client records the keep-mine/use-server choice without a 409 in
 * the browser console/network log. `version` is null only when the
 * named base version's record no longer exists.
 */
export interface SettingsWriteConflict {
  data: Record<string, unknown>;
  updatedAt: Date;
  version: number | null;
}

export interface WriteSettingsResult {
  updatedAt: Date;
  version: number;
  conflict: SettingsWriteConflict | null;
}

/**
 * The stale-base verdict shared by the user and workspace writers:
 * the stored record as a conflict when it moved past the caller's
 * `baseUpdatedAt`/`baseVersion`, else null. Omitting both bases
 * keeps last-write-wins (backup restore relies on exactly that).
 */
export function settingsWriteConflict(
  current: AssembledSettings | null,
  options: WriteSettingsOptions,
): SettingsWriteConflict | null {
  const staleByStamp =
    options.baseUpdatedAt !== undefined &&
    current !== null &&
    current.updatedAt.getTime() > new Date(options.baseUpdatedAt).getTime();
  const staleByVersion =
    options.baseVersion !== undefined && current?.version !== options.baseVersion;
  if (!staleByStamp && !staleByVersion) return null;
  return {
    data: current?.data ?? {},
    updatedAt: current?.updatedAt ?? new Date(),
    version: current?.version ?? null,
  };
}

/**
 * Whole-object settings save as per-key row writes (database.md §1,
 * PLAN row 20): one transaction under a per-account advisory lock, so
 * the base-version check and the diff apply atomically against the
 * same rows. Only changed keys upsert (per-key version +1), absent
 * keys delete, the sentinel counter increments once per effective
 * save, and an identical re-save writes nothing and returns the
 * stored version/stamp (no stale-base churn for other clients) —
 * checked before the stale-base verdict, like `layouts.save`, so a
 * re-save of exactly what the server holds never conflicts. A
 * genuinely stale base returns the stored record as `conflict`
 * data and writes nothing.
 */
export async function writeUserSettings(
  db: Db,
  userId: string,
  data: Record<string, unknown>,
  options: WriteSettingsOptions = {},
): Promise<WriteSettingsResult> {
  const next = { ...data };
  delete next[SETTINGS_VERSION_KEY];
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`dockflow-user-settings:${userId}`}))`,
    );
    const rows = await tx
      .select({
        key: userSettings.key,
        value: userSettings.value,
        schemaVersion: userSettings.schemaVersion,
        version: userSettings.version,
        updatedAt: userSettings.updatedAt,
      })
      .from(userSettings)
      .where(eq(userSettings.userId, userId));
    // Settings written by a newer build are never overwritten by this one.
    for (const row of rows) assertReadableSchemaVersion('user_settings', row.schemaVersion);
    const current = assembleSettingsObject(rows);
    const diff = diffSettingsObject(new Map(Object.entries(current?.data ?? {})), next);
    if (diff.upserts.length === 0 && diff.deletes.length === 0) {
      return {
        updatedAt: current?.updatedAt ?? new Date(),
        version: current?.version ?? 0,
        conflict: null,
      };
    }
    const conflict = settingsWriteConflict(current, options);
    if (conflict) {
      return { updatedAt: conflict.updatedAt, version: conflict.version ?? 0, conflict };
    }
    const updatedAt = new Date();
    for (const upsert of diff.upserts) {
      await tx
        .insert(userSettings)
        .values({
          userId,
          key: upsert.key,
          value: upsert.value === null ? sql`'null'::jsonb` : upsert.value,
          schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
          updatedAt,
        })
        .onConflictDoUpdate({
          target: [userSettings.userId, userSettings.key],
          set: {
            value: upsert.value === null ? sql`'null'::jsonb` : upsert.value,
            schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
            updatedAt,
            version: sql`${userSettings.version} + 1`,
          },
        });
    }
    if (diff.deletes.length > 0) {
      await tx
        .delete(userSettings)
        .where(and(eq(userSettings.userId, userId), inArray(userSettings.key, diff.deletes)));
    }
    const version = (current?.version ?? 0) + 1;
    await tx
      .insert(userSettings)
      .values({
        userId,
        key: SETTINGS_VERSION_KEY,
        value: version,
        schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
        version,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [userSettings.userId, userSettings.key],
        set: { value: version, schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION, version, updatedAt },
      });
    return { updatedAt, version, conflict: null };
  });
}
