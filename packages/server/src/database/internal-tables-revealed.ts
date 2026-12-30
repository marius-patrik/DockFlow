import { isMachineOwner } from '../assistant';
import { requireDb } from '../procedure';
import { readUserSettingValues } from '../settings-rows/read-user-setting-values';
import type { SessionUser } from './session-user';

export async function internalTablesRevealed(user: SessionUser): Promise<boolean> {
  if (!(await isMachineOwner(user))) return false;
  const db = requireDb();
  const data = await readUserSettingValues(db, user.id, ['database.showInternalTables']);
  return data['database.showInternalTables'] === true;
}
