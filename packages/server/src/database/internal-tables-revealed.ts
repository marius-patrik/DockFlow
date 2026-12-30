import { userSettings } from '@dockflow/client/db/schema';
import { eq } from 'drizzle-orm';
import { isMachineOwner } from '../machine-owner';
import { requireDb } from '../require-db';
import type { SessionUser } from './session-user';

export async function internalTablesRevealed(user: SessionUser): Promise<boolean> {
  if (!(await isMachineOwner(user))) return false;
  const db = requireDb();
  const data = await readUserSettingValues(db, user.id, ['database.showInternalTables']);
  return data['database.showInternalTables'] === true;
}
