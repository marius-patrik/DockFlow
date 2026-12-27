import { eq } from 'drizzle-orm';
import { userSettings } from '../../db/schema';
import { isPercyOwner } from '../percy';
import { requireDb } from '../procedure';
import type { SessionUser } from './session-user';

export async function internalTablesRevealed(user: SessionUser): Promise<boolean> {
  if (!(await isPercyOwner(user))) return false;
  const db = requireDb();
  const [row] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, user.id))
    .limit(1);
  const data = row?.data as Record<string, unknown> | undefined;
  return data?.['database.showInternalTables'] === true;
}
