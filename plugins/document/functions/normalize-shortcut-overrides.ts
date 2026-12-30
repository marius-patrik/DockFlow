import { BY_ID, type ShortcutOverrides } from './keyboard-shortcuts';
import { normalizeShortcutBinding } from './normalize-shortcut-binding';

/** Drop unknown ids / invalid bindings from a stored override record. */
export function normalizeShortcutOverrides(raw: unknown): ShortcutOverrides {
  if (!raw || typeof raw !== 'object') return {};
  const next: ShortcutOverrides = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!BY_ID.has(id) || typeof value !== 'string') continue;
    if (value === '') next[id] = '';
    else {
      const normalized = normalizeShortcutBinding(value);
      if (normalized) next[id] = normalized;
    }
  }
  return next;
}
