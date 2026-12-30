import { getDb } from '@dockflow/client/db/index';
import { sshHosts, userActiveHost } from '@dockflow/client/db/schema';
import { type HostInfo, LOCAL_HOST } from '@dockflow/client/lib/host-types';
import { eq } from 'drizzle-orm';
import { hostInfo } from './host-info';

/** The user's selected host; Local when unset, deleted, or no DB. */
export async function activeHost(userId: string): Promise<HostInfo> {
  const db = getDb();
  if (!db) return LOCAL_HOST;
  const [active] = await db
    .select()
    .from(userActiveHost)
    .where(eq(userActiveHost.userId, userId))
    .limit(1);
  if (!active?.hostId) return LOCAL_HOST;
  const [row] = await db.select().from(sshHosts).where(eq(sshHosts.id, active.hostId)).limit(1);
  return row && row.userId === userId ? hostInfo(row) : LOCAL_HOST;
}
