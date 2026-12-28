import { rm } from 'node:fs/promises';
import path from 'node:path';
import { isTrashExpired } from './is-trash-expired';
import { readTrashEntries } from './read-trash-entries';
import { trashRetentionDaysForUser } from './trash-retention-days-for-user';
import { trashRootForUser as trashRoot } from './trash-root-for-user';

/** Permanently remove entries past retention; returns how many went. */
export async function purgeExpiredTrash(
  userId: string,
  now = Date.now(),
  retentionDays?: number,
): Promise<number> {
  const retention = retentionDays ?? (await trashRetentionDaysForUser(userId));
  const entries = await readTrashEntries(userId);
  let purged = 0;
  for (const entry of entries) {
    if (!isTrashExpired(entry.deletedAt, now, retention)) continue;
    await rm(path.join(trashRoot(userId), entry.id), { recursive: true, force: true });
    purged += 1;
  }
  return purged;
}
