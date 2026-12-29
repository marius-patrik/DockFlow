import { useMemo, useState } from 'react';
import type { KeychainItemType, VaultItemRecord } from '../keychain-types';

export type KeychainCategory =
  'all' | 'favourites' | KeychainItemType | 'trash' | `folder:${string}`;

export interface KeychainSearch {
  query: string;
  setQuery: (query: string) => void;
  category: KeychainCategory;
  setCategory: (category: KeychainCategory) => void;
  /** Records after category + query filtering, favourites first. */
  filtered: VaultItemRecord[];
  folders: string[];
}

/**
 * Search/filter state for the vault list. Kept in a hook so the omnibar
 * contribution (parallel work, `useOmnibarContribution`) can drive the
 * same state: placeholder + suggestions from `filtered`, onChange ->
 * `setQuery`, onSubmit -> select first match. See integration notes.
 */
export function useKeychainSearch(records: VaultItemRecord[]): KeychainSearch {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<KeychainCategory>('all');
  const folders = useMemo(
    () =>
      [...new Set(records.map((record) => record.folder).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [records],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records
      .filter((record) => {
        if (category === 'trash') return record.trashedAt !== null;
        if (record.trashedAt !== null) return false;
        if (category === 'favourites') return record.favourite;
        if (category.startsWith('folder:')) return record.folder === category.slice(7);
        if (category !== 'all') return record.type === category;
        return true;
      })
      .filter(
        (record) =>
          !needle ||
          record.title.toLowerCase().includes(needle) ||
          record.username.toLowerCase().includes(needle) ||
          record.folder.toLowerCase().includes(needle) ||
          record.tags.some((tag) => tag.toLowerCase().includes(needle)) ||
          record.urls.some((url) => url.toLowerCase().includes(needle)),
      )
      .sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.title.localeCompare(b.title));
  }, [records, query, category]);
  return { query, setQuery, category, setCategory, filtered, folders };
}
