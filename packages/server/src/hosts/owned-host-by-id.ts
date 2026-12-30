import { getDb } from '@dockflow/client/db/index';
import { sshHosts } from '@dockflow/client/db/schema';
import type { HostInfo } from '@dockflow/client/lib/host-types';
import { eq } from 'drizzle-orm';
import { hostInfo } from './host-info';

/** One owned host by id (per-host shell without switching active). */
export async function ownedHostById(userId: string, id: number): Promise<HostInfo | null> {
  const db = getDb();
  if (!db) return null;
  const [row] = await db.select().from(sshHosts).where(eq(sshHosts.id, id)).limit(1);
  return row && row.userId === userId ? hostInfo(row) : null;
}
