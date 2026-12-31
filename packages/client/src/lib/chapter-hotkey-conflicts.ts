import { chapterHotkeys } from './chapter-hotkeys';

/** Conflicts between chapter defaults and existing bindings (action→keys). */
export function chapterHotkeyConflicts(existing: Record<string, string>): string[] {
  const taken = new Map(
    Object.entries(existing).map(([action, keys]) => [keys.toLowerCase(), action]),
  );
  return chapterHotkeys()
    .filter((hotkey) => {
      const owner = taken.get(hotkey.defaultBinding.toLowerCase());
      return owner !== undefined && owner !== hotkey.action;
    })
    .map(
      (hotkey) =>
        `${hotkey.defaultBinding} already bound to ${taken.get(hotkey.defaultBinding.toLowerCase())}`,
    );
}
