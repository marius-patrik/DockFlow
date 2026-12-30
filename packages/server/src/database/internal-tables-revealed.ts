import { userSettings } from '@dockflow/client/db/schema';
import { eq } from 'drizzle-orm';
import { isMachineOwner } from '../machine-owner';
import { requireDb } from '../require-db';
import type { SessionUser } from './session-user';

export async function internalTablesRevealed(user: SessionUser): Promise<boolean> {
  if (!(await isMachineOwner(user))) return false;
  const db = requireDb();
  const [row] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, user.id))
    .limit(1);
  const data = row?.data as Record<string, unknown> | undefined;
  return data?.['database.showInternalTables'] === true;
}
