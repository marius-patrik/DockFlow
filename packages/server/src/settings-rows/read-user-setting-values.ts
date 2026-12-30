import { userSettings } from '@dockflow/client/db/schema';
import { and, eq, inArray } from 'drizzle-orm';
import type { requireDb } from '../procedure';

type Db = ReturnType<typeof requireDb>;

/**
 * Read named setting keys for one account straight from the per-key
 * rows (database.md §1, PLAN row 20) — server readers that need one
 * or two keys never load the whole settings object.
 */
export async function readUserSettingValues(
  db: Db,
  userId: string,
  keys: string[],
): Promise<Record<string, unknown>> {
  if (keys.length === 0) return {};
  const rows = await db
    .select({ key: userSettings.key, value: userSettings.value })
    .from(userSettings)
    .where(and(eq(userSettings.userId, userId), inArray(userSettings.key, keys)));
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}
