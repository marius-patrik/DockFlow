import { eq } from 'drizzle-orm';
import { workspaceSettings } from '../db/schema';
import { assertReadableSchemaVersion } from '../db/schema-version';
import type { requireDb } from '../require-db';
import { type AssembledSettings, assembleSettingsObject } from './assemble-settings-object';

type Db = ReturnType<typeof requireDb>;

/** Read one workspace's setting defaults from its per-key rows (§1). */
export async function readWorkspaceSettings(
  db: Db,
  workspaceId: string,
): Promise<AssembledSettings | null> {
  const rows = await db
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
  return assembleSettingsObject(rows);
}
