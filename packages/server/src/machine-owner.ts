import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { asc } from 'drizzle-orm';
import { configuredOwnerEmail } from './configured-owner-email';
import { user } from './db/auth-schema';
import { getDb } from './db/index';

/**
 * Machine owner rule, shared by the Assistant, host-access
 * administration and host-access itself: DOCKFLOW_OWNER_EMAIL if set,
 * otherwise the first registered user in the database.
 *
 * Lives in its own module so host-access can consult it without an
 * import cycle through assistant.ts (which imports procedure.ts,
 * which imports host-access.ts).
 */
export async function isMachineOwner(candidate: { id: string; email: string }): Promise<boolean> {
  const configured = configuredOwnerEmail();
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
