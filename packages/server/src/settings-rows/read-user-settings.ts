import { userSettings } from '@dockflow/client/db/schema';
import { assertReadableSchemaVersion } from '@dockflow/client/db/schema-version';
import { eq } from 'drizzle-orm';
import type { requireDb } from '../procedure';
import { type AssembledSettings, assembleSettingsObject } from './assemble-settings-object';

type Db = ReturnType<typeof requireDb>;

/**
 * Read one account's settings object from its per-key rows
 * (database.md §1, PLAN row 20). Rows written by a newer build
 * (schema_version ahead of this build) refuse the read instead of
 * silently dropping keys this build cannot interpret.
 */
export async function readUserSettings(db: Db, userId: string): Promise<AssembledSettings | null> {
  const rows = await db
    .select({
      key: userSettings.key,
      value: userSettings.value,
      schemaVersion: userSettings.schemaVersion,
      version: userSettings.version,
      updatedAt: userSettings.updatedAt,
    })
    .from(userSettings)
    .where(eq(userSettings.userId, userId));
  for (const row of rows) assertReadableSchemaVersion('user_settings', row.schemaVersion);
  return assembleSettingsObject(rows);
}
