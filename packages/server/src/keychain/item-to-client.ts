import type { keychainItems } from '@dockflow/client/db/keychain-schema';
import type { z } from 'zod';
import type { itemTypeInput } from './keychain-inputs';

export function itemToClient(row: typeof keychainItems.$inferSelect) {
  return {
    id: row.id,
    vaultId: row.vaultId,
    type: row.type as z.infer<typeof itemTypeInput>,
    title: row.title,
    username: row.username,
    urls: (row.urls as string[]) ?? [],
    folder: row.folder,
    tags: (row.tags as string[]) ?? [],
    favourite: row.favourite,
    encryptedPayload: row.encryptedPayload,
    trashedAt: row.trashedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
