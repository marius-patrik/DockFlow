import { user } from '@dockflow/client/db/auth-schema';
import { asc } from 'drizzle-orm';
import { requireDb } from './require-db';

/** Every account oldest-first with stored roles, for role resolution. */
export async function accountsOldestFirst() {
  const db = requireDb();
  return db
    .select({ id: user.id, email: user.email, role: user.role })
    .from(user)
    .orderBy(asc(user.createdAt), asc(user.email));
}
