import { VIDEO_HOTKEYS, type VideoHotkey } from './video-hotkeys';
import { fold } from './video-hotkeys-fold';

/** Diacritics-folded catalogue search over label, action and binding. */
export function searchHotkeys(query: string): VideoHotkey[] {
  const needle = fold(query.trim());
  if (!needle) return VIDEO_HOTKEYS;
  return VIDEO_HOTKEYS.filter((entry) =>
    fold(`${entry.label} ${entry.action} ${entry.defaultBinding} ${entry.keyLabel ?? ''}`).includes(
      needle,
    ),
  );
}
