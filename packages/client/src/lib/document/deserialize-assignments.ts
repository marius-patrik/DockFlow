import { DOCUMENT_SHORTCUTS, type ShortcutAssignments } from './keyboard-shortcuts';
import { normalizeBinding } from './normalize-binding';

export function deserializeAssignments(raw: unknown): ShortcutAssignments {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Corrupt stored assignments read as none; defaults apply.
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const known = new Set(DOCUMENT_SHORTCUTS.map((entry) => entry.id));
  const result: ShortcutAssignments = {};
  for (const [template, overrides] of Object.entries(parsed as Record<string, unknown>)) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) continue;
    const clean: Record<string, string | null> = {};
    for (const [id, binding] of Object.entries(overrides as Record<string, unknown>)) {
      if (!known.has(id)) continue;
      if (binding === null) clean[id] = null;
      else {
        const normalized = normalizeBinding(binding);
        if (normalized) clean[id] = normalized;
      }
    }
    if (Object.keys(clean).length > 0) result[template] = clean;
  }
  return result;
}
