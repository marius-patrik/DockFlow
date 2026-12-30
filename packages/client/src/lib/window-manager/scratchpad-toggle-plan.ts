import type { ScratchpadEntry, ScratchpadTogglePlan } from './scratchpad';

/**
 * Toggle plan: if anything is shown, hide all shown. Otherwise show
 * the longest-waiting hidden entry and rotate it to the end, so
 * repeated show/hide cycles through every scratchpad window.
 */
export function scratchpadTogglePlan(entries: ScratchpadEntry[]): ScratchpadTogglePlan {
  const shown = entries.filter((entry) => entry.shown);
  if (shown.length > 0) {
    return {
      show: null,
      hide: shown.map((entry) => entry.panelId),
      entries: entries.map((entry) => ({ ...entry, shown: false })),
    };
  }
  const [next, ...rest] = entries;
  if (!next) return { show: null, hide: [], entries: [] };
  return {
    show: next.panelId,
    hide: [],
    entries: [...rest, { ...next, shown: true }],
  };
}
