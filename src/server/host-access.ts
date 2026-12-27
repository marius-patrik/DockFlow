import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import { user } from '../db/auth-schema';

/**
 * Host access: the per-account permission to touch the machine
 * Dockflow runs on (terminal, files, git, database writes, ACP
 * agents, destructive MCP tools). Registration is open and every
 * account starts without it (`user.host_access` defaults false);
 * the machine owner grants it in Settings → Host access.
 * Contract: docs/plans/host-access.md.
 *
 * Read fresh from Postgres on every gated call so revoking the
 * flag takes effect immediately, session cache or not.
 */
export async function hasHostAccess(userId: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const [row] = await db
    .select({ hostAccess: user.hostAccess })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row?.hostAccess === true;
}

export async function requireHostAccess(userId: string): Promise<void> {
  if (!(await hasHostAccess(userId))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Host access required. The machine owner can grant it in Settings → Host access.',
    });
  }
}
