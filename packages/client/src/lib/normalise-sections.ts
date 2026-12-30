import type { SectionCustomisation } from '@dockflow/plugin-music/functions/music-settings';
import { safeParse } from './music-settings-safe-parse';

/**
 * Section order + visibility: unknown ids dropped, duplicates dropped,
 * sections the user has never seen appended visible (so a new panel
 * section appears instead of being silently hidden by an old setting).
 * `settings` can never be hidden — it is where hiding is undone.
 */
export function normaliseSections(
  value: unknown,
  known: readonly string[],
): SectionCustomisation[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  const out: SectionCustomisation[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const id =
        typeof entry === 'string'
          ? entry
          : entry && typeof entry === 'object'
            ? String((entry as { id?: unknown | undefined }).id ?? '')
            : '';
      if (!known.includes(id) || out.some((s) => s.id === id)) continue;
      const visible =
        entry && typeof entry === 'object'
          ? (entry as { visible?: unknown }).visible !== false
          : true;
      out.push({ id, visible: id === 'settings' ? true : visible });
    }
  }
  for (const id of known) {
    if (!out.some((s) => s.id === id)) out.push({ id, visible: true });
  }
  return out;
}
