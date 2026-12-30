import type { VaultItemRecord } from '@dockflow/plugin-keychain/functions/keychain-types';
import type { KeychainCategory } from '@dockflow/plugin-keychain/functions/keychain-vault';

export function countKeychainCategory(
  records: VaultItemRecord[],
  category: KeychainCategory,
): number {
  return records.filter((record) => {
    if (category === 'trash') return record.trashedAt !== null;
    if (record.trashedAt !== null) return false;
    if (category === 'all') return true;
    if (category === 'favourites') return record.favourite;
    if (category.startsWith('folder:')) return record.folder === category.slice(7);
    return record.type === category;
  }).length;
}
