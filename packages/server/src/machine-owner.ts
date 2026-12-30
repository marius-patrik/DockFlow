import { user } from '@dockflow/client/db/auth-schema';
import { getDb } from '@dockflow/client/db/index';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { asc } from 'drizzle-orm';

/**
 * Machine owner rule, shared by the Assistant bridge, host-access
 * administration and host-access itself: DOCKFLOW_OWNER_EMAIL if set,
 * otherwise the first registered user in the database. Legacy
 * PERCY_* / ASSISTANT_BRIDGE_* env names are honoured as fallbacks
 * so existing installs keep working.
 *
 * Lives in its own module so host-access can consult it without an
 * import cycle through assistant.ts (which imports procedure.ts,
 * which imports host-access.ts).
 */
export async function isMachineOwner(candidate: { id: string; email: string }): Promise<boolean> {
  const configured = (
    process.env.DOCKFLOW_OWNER_EMAIL ??
    process.env.ASSISTANT_BRIDGE_EMAIL ??
    process.env.PERCY_BRIDGE_EMAIL
  )
    ?.trim()
    .toLowerCase();
  if (configured) {
    return candidate.email.trim().toLowerCase() === configured;
  }
  const db = getDb();
  if (!db) return false;
  try {
    const [first] = await db
      .select({ id: user.id })
      .from(user)
      .orderBy(asc(user.createdAt), asc(user.email))
      .limit(1);
    return first?.id === candidate.id;
  } catch (error) {
    ignoreCaughtError(
      'is machine owner in machine owner',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return false;
  }
}
