import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { PINNED_PANEL_IDS_KEY } from './core';

let pinnedPanelIdSet: Set<string> | null = null;

export function loadPinnedPanelIds(): Set<string> {
  if (pinnedPanelIdSet) return pinnedPanelIdSet;
  try {
    const raw = readScopedMirror(PINNED_PANEL_IDS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    pinnedPanelIdSet = new Set(
      Array.isArray(parsed)
        ? parsed
            .filter((id): id is string => typeof id === 'string')
            .map((id) => (id === 'chat' ? 'agent' : id))
        : [],
    );
  } catch {
    pinnedPanelIdSet = new Set();
  }
  return pinnedPanelIdSet;
}
