import { MAX_PINNED_ITEMS } from '@dockflow/lib/github-discovery';

export function validatePinnedSelection(ids: string[]): { ok: boolean; reason: string | null } {
  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) return { ok: false, reason: 'Duplicate pinned items.' };
  if (ids.length > MAX_PINNED_ITEMS)
    return { ok: false, reason: `At most ${MAX_PINNED_ITEMS} items can be pinned.` };
  return { ok: true, reason: null };
}
