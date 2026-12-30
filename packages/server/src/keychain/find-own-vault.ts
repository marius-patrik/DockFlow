import { keychainVaults } from '@dockflow/client/db/keychain-schema';
import { eq } from 'drizzle-orm';
import type { requireDb } from '../require-db';

export async function findOwnVault(db: ReturnType<typeof requireDb>, userId: string) {
  const [row] = await db
    .select()
    .from(keychainVaults)
    .where(eq(keychainVaults.userId, userId))
    .limit(1);
  return row ?? null;
}
