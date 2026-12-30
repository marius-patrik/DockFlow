import { getDb } from '@dockflow/client/db/index';
import { type SshHost, sshHosts, userActiveHost } from '@dockflow/client/db/schema';
import { type HostAuthMethod, type HostInfo, LOCAL_HOST } from '@dockflow/client/lib/host-types';
import { eq } from 'drizzle-orm';

export function hostInfo(row: SshHost): HostInfo {
  return {
    id: row.id,
    ownerId: row.userId,
    name: row.name,
    kind: 'ssh',
    hostname: row.hostname,
    username: row.username,
    port: row.port,
    identityFile: row.identityFile,
    proxyJump: row.proxyJump,
    defaultPath: row.defaultPath,
    sshAlias: row.sshAlias,
    source: row.source === 'ssh-config' ? 'ssh-config' : 'manual',
    authMethod: (['agent', 'identity-file', 'keychain-key', 'keychain-password'].includes(
      row.authMethod,
    )
      ? row.authMethod
      : 'agent') as HostAuthMethod,
    credentialItemId: row.credentialItemId,
  };
}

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

/** One owned host by id (per-host shell without switching active). */
export async function ownedHostById(userId: string, id: number): Promise<HostInfo | null> {
  const db = getDb();
  if (!db) return null;
  const [row] = await db.select().from(sshHosts).where(eq(sshHosts.id, id)).limit(1);
  return row && row.userId === userId ? hostInfo(row) : null;
}
