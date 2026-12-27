import { eq } from 'drizzle-orm';
import { keychainVaults } from '../../db/keychain-schema';
import type { requireDb } from '../procedure';

export async function findOwnVault(db: ReturnType<typeof requireDb>, userId: string) {
  const [row] = await db
    .select()
    .from(keychainVaults)
    .where(eq(keychainVaults.userId, userId))
    .limit(1);
  return row ?? null;
}
