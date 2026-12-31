import type { VideoHotkey } from './video-hotkeys';

/** Effective binding for a catalogue entry under user overrides. */
export function effectiveHotkeyBinding(
  entry: VideoHotkey,
  overrides: Record<string, string>,
): string {
  return overrides[entry.commandId] ?? entry.defaultBinding;
}
