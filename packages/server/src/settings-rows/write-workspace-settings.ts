import { and, eq, inArray, sql } from 'drizzle-orm';
import { workspaceSettings } from '../db/schema';
import { assertReadableSchemaVersion, CURRENT_PAYLOAD_SCHEMA_VERSION } from '../db/schema-version';
import type { requireDb } from '../require-db';
import { assembleSettingsObject } from './assemble-settings-object';
import { diffSettingsObject } from './diff-settings-object';
import { SETTINGS_VERSION_KEY } from './settings-version-key';
import {
  settingsWriteConflict,
  type WriteSettingsOptions,
  type WriteSettingsResult,
} from './write-user-settings';

type Db = ReturnType<typeof requireDb>;

/**
 * Whole-object workspace-defaults save as per-key row writes (§1):
 * the `writeUserSettings` mechanism scoped to one workspace, with
 * the writer recorded on every changed row. Authorization (owner/
 * admin) is the caller's check before this runs. Identical re-save
 * and stale-base-as-`conflict`-data semantics match the user writer.
 */
export async function writeWorkspaceSettings(
  db: Db,
  workspaceId: string,
  updatedBy: string,
  data: Record<string, unknown>,
  options: WriteSettingsOptions = {},
): Promise<WriteSettingsResult> {
  const next = { ...data };
  delete next[SETTINGS_VERSION_KEY];
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`dockflow-workspace-settings:${workspaceId}`}))`,
    );
    const rows = await tx
      .select({
        key: workspaceSettings.key,
        value: workspaceSettings.value,
        schemaVersion: workspaceSettings.schemaVersion,
        version: workspaceSettings.version,
        updatedAt: workspaceSettings.updatedAt,
      })
      .from(workspaceSettings)
      .where(eq(workspaceSettings.workspaceId, workspaceId));
    for (const row of rows) assertReadableSchemaVersion('workspace_settings', row.schemaVersion);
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
        .insert(workspaceSettings)
        .values({
          workspaceId,
          key: upsert.key,
          value: upsert.value === null ? sql`'null'::jsonb` : upsert.value,
          schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
          updatedBy,
          updatedAt,
        })
        .onConflictDoUpdate({
          target: [workspaceSettings.workspaceId, workspaceSettings.key],
          set: {
            value: upsert.value === null ? sql`'null'::jsonb` : upsert.value,
            schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
            updatedBy,
            updatedAt,
            version: sql`${workspaceSettings.version} + 1`,
          },
        });
    }
    if (diff.deletes.length > 0) {
      await tx
        .delete(workspaceSettings)
        .where(
          and(
            eq(workspaceSettings.workspaceId, workspaceId),
            inArray(workspaceSettings.key, diff.deletes),
          ),
        );
    }
    const version = (current?.version ?? 0) + 1;
    await tx
      .insert(workspaceSettings)
      .values({
        workspaceId,
        key: SETTINGS_VERSION_KEY,
        value: version,
        schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
        version,
        updatedBy,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [workspaceSettings.workspaceId, workspaceSettings.key],
        set: {
          value: version,
          schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
          version,
          updatedBy,
          updatedAt,
        },
      });
    return { updatedAt, version, conflict: null };
  });
}
