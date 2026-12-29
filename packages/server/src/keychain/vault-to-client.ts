import type { keychainVaults } from '@dockflow/client/db/keychain-schema';
import type { z } from 'zod';
import type { kdfParamsInput } from './keychain-inputs';

export function vaultToClient(row: typeof keychainVaults.$inferSelect) {
  return {
    id: row.id,
    kdfSalt: row.kdfSalt,
    kdfParams: row.kdfParams as z.infer<typeof kdfParamsInput>,
    wrappedKey: row.wrappedKey,
    recoverySalt: row.recoverySalt,
    recoveryWrappedKey: row.recoveryWrappedKey,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
