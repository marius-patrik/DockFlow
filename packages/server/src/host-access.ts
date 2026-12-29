import { user } from '@dockflow/client/db/auth-schema';
import { getDb } from '@dockflow/client/db/index';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { isMachineOwner } from './machine-owner';

/**
 * Host access: the per-account permission to touch the machine
 * Dockflow runs on (terminal, files, git, database writes, ACP
 * agents, destructive MCP tools). Registration is open and every
 * account starts without it (`user.host_access` defaults false);
 * the machine owner grants it in Settings → Host access. The
 * machine owner themself always has it: on a fresh install the
 * first registered account is the owner, and without this every
 * host-gated surface (files/git/LSP/watch socket) 403s until the
 * owner finds the self-grant toggle.
 * Contract: .agents/notes/plans/host-access.md.
 *
 * Read fresh from Postgres on every gated call so revoking the
 * flag takes effect immediately, session cache or not.
 */
export async function hasHostAccess(userId: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const [row] = await db
    .select({ hostAccess: user.hostAccess, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (!row) return false;
  if (row.hostAccess === true) return true;
  return isMachineOwner({ id: userId, email: row.email });
}

export async function requireHostAccess(userId: string): Promise<void> {
  if (!(await hasHostAccess(userId))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Host access required. The machine owner can grant it in Settings → Host access.',
    });
  }
}
