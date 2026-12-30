import { userSettings } from '@dockflow/client/db/schema';
import { resolveTrashRetentionDays } from '@dockflow/client/lib/trash-retention/resolve-trash-retention-days';
import { eq } from 'drizzle-orm';
import { requireDb } from '../require-db';

/** The account's trash retention setting, default when unset/unreadable. */
export async function trashRetentionDaysForUser(userId: string): Promise<number> {
  try {
    const db = requireDb();
    const [row] = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1);
    const data = row?.data as Record<string, unknown> | undefined;
    return resolveTrashRetentionDays(data?.['general.trashRetentionDays']);
  } catch {
    return resolveTrashRetentionDays(undefined);
  }
}
