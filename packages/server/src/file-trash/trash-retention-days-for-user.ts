import { resolveTrashRetentionDays } from '@dockflow/client/lib/trash-retention/resolve-trash-retention-days';
import { eq } from 'drizzle-orm';
import { requireDb } from '../require-db';
import { readUserSettingValues } from '../settings-rows/read-user-setting-values';

/** The account's trash retention setting, default when unset/unreadable. */
export async function trashRetentionDaysForUser(userId: string): Promise<number> {
  try {
    const db = requireDb();
    const data = await readUserSettingValues(db, userId, ['general.trashRetentionDays']);
    return resolveTrashRetentionDays(data['general.trashRetentionDays']);
  } catch {
    return resolveTrashRetentionDays(undefined);
  }
}
