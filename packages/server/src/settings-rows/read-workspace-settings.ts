import { workspaceSettings } from '@dockflow/client/db/schema';
import { assertReadableSchemaVersion } from '@dockflow/client/db/schema-version';
import { eq } from 'drizzle-orm';
import type { requireDb } from '../procedure';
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
