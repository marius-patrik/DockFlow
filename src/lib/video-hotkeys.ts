/**
 * Video hotkey catalogue (VLC parity §27, slice 24): every VLC default
 * key as data over the shared keybinding registry. The panel registers
 * each entry as a rebindable command gated to the active Video panel;
 * the sidebar reference, server catalogue/conflict procedures and unit
 * tests read the same list. Pure: no DOM, no React.
 */

export type VideoHotkeyGroup =
  | 'transport'
  | 'seek'
  | 'audio'
  | 'rate'
  | 'display'
  | 'tracks'
  | 'misc';

export interface VideoHotkey {
  commandId: string;
  /** Dispatcher action key; percent actions carry the digit. */
  action: string;
  label: string;
  /** Dockflow binding format (`space`, `shift+arrowleft`, `mod+t`). */
  defaultBinding: string;
  /** Human key label when it differs from the binding (the `+` key). */
  keyLabel?: string;
  group: VideoHotkeyGroup;
}

export const VIDEO_HOTKEY_WHEN = "activePanelId == 'video'";

const hotkey = (
  commandId: string,
  action: string,
  label: string,
  defaultBinding: string,
  group: VideoHotkeyGroup,
  keyLabel?: string,
): VideoHotkey => ({
  commandId,
  action,
  label,
  defaultBinding,
  group,
  ...(keyLabel ? { keyLabel } : {}),
});

export const VIDEO_HOTKEYS: VideoHotkey[] = [
  hotkey('video.playPause', 'play-pause', 'Play / pause', 'space', 'transport'),
  hotkey('video.stop', 'stop', 'Stop', 's', 'transport'),
  hotkey('video.fullscreen', 'fullscreen', 'Fullscreen', 'f', 'transport'),
  hotkey('video.exitFullscreen', 'exit-fullscreen', 'Exit fullscreen', 'escape', 'transport'),
  hotkey('video.next', 'next', 'Next in queue', 'n', 'transport'),
  hotkey('video.previous', 'previous', 'Previous in queue', 'p', 'transport'),
  hotkey('video.loop', 'loop', 'Cycle loop mode', 'l', 'transport'),
  hotkey('video.shuffle', 'shuffle', 'Toggle shuffle (random)', 'r', 'transport'),
  hotkey('video.seekBack', 'seek-back', 'Jump back (short)', 'arrowleft', 'seek'),
  hotkey('video.seekForward', 'seek-forward', 'Jump forward (short)', 'arrowright', 'seek'),
  hotkey('video.seekBackLong', 'seek-back-long', 'Jump back (long)', 'shift+arrowleft', 'seek'),
  hotkey(
    'video.seekForwardLong',
    'seek-forward-long',
    'Jump forward (long)',
    'shift+arrowright',
    'seek',
  ),
  hotkey('video.seekBackMedium', 'seek-back-medium', 'Jump back (medium)', 'mod+arrowleft', 'seek'),
  hotkey(
    'video.seekForwardMedium',
    'seek-forward-medium',
    'Jump forward (medium)',
    'mod+arrowright',
    'seek',
  ),
  hotkey('video.frameStep', 'frame-step', 'Frame step forward', 'e', 'seek'),
  hotkey('video.goToTime', 'go-to-time', 'Go to time', 'mod+t', 'seek'),
  hotkey('video.abLoop', 'ab-loop', 'A–B loop set / clear', 'mod+l', 'seek'),
  ...Array.from({ length: 10 }, (_, digit) =>
    hotkey(
      `video.seekPercent${digit}`,
      `seek-percent-${digit}`,
      `Seek to ${digit * 10}%`,
      String(digit),
      'seek',
    ),
  ),
  hotkey('video.volumeUp', 'volume-up', 'Volume up', 'arrowup', 'audio'),
  hotkey('video.volumeDown', 'volume-down', 'Volume down', 'arrowdown', 'audio'),
  hotkey('video.mute', 'mute', 'Mute / unmute', 'm', 'audio'),
  hotkey('video.audioDelayDown', 'audio-delay-down', 'Audio delay −50 ms', 'j', 'audio'),
  hotkey('video.audioDelayUp', 'audio-delay-up', 'Audio delay +50 ms', 'k', 'audio'),
  hotkey('video.rateUp', 'rate-up', 'Faster', 'shift+=', 'rate', '+'),
  hotkey('video.rateDown', 'rate-down', 'Slower', '-', 'rate'),
  hotkey('video.rateNormal', 'rate-normal', 'Normal rate', '=', 'rate'),
  hotkey('video.rateStepDown', 'rate-step-down', 'Fine rate step down', '[', 'rate'),
  hotkey('video.rateStepUp', 'rate-step-up', 'Fine rate step up', ']', 'rate'),
  hotkey('video.rateFineUp', 'rate-fine-up', 'Rate fine up', 'mod+arrowup', 'rate'),
  hotkey('video.rateFineDown', 'rate-fine-down', 'Rate fine down', 'mod+arrowdown', 'rate'),
  hotkey('video.aspectCycle', 'aspect-cycle', 'Cycle aspect ratio', 'a', 'display'),
  hotkey('video.cropCycle', 'crop-cycle', 'Cycle crop', 'c', 'display'),
  hotkey('video.fitCycle', 'fit-cycle', 'Cycle fit / original size', 'o', 'display'),
  hotkey('video.zoomCycle', 'zoom-cycle', 'Cycle zoom', 'z', 'display'),
  hotkey('video.deinterlaceCycle', 'deinterlace-cycle', 'Cycle deinterlace mode', 'd', 'display'),
  hotkey('video.timeDisplay', 'time-display', 'Cycle time display', 't', 'display'),
  hotkey('video.subtitleCycle', 'subtitle-cycle', 'Cycle subtitle track', 'v', 'tracks'),
  hotkey('video.audioCycle', 'audio-cycle', 'Cycle audio track', 'b', 'tracks'),
  hotkey('video.subtitleDelayDown', 'subtitle-delay-down', 'Subtitle delay −50 ms', 'g', 'tracks'),
  hotkey('video.subtitleDelayUp', 'subtitle-delay-up', 'Subtitle delay +50 ms', 'h', 'tracks'),
  hotkey('video.bookmarkHere', 'bookmark-here', 'Bookmark here', 'mod+b', 'misc'),
  hotkey('video.snapshot', 'snapshot', 'Snapshot frame', 'shift+s', 'misc'),
  hotkey('video.recordToggle', 'record-toggle', 'Record toggle', 'shift+r', 'misc'),
];

export const VIDEO_HOTKEY_STATUS = [
  {
    surface: 'Numpad crop/zoom variants',
    status:
      'Browser key events do not reliably distinguish numpad keys from the main keyboard; the main-keyboard crop (C) and zoom (Z) cycles are the supported path, and any key can be rebound in Settings → Keybindings.',
  },
  {
    surface: 'Scope',
    status:
      'Video hotkeys fire only while the Video panel is active and never while typing; panel-scoped bindings win over ungated shell bindings on the same key. Rebind or unbind any of them in Settings → Keybindings.',
  },
  {
    surface: 'Global hotkeys when unfocused',
    status: 'Needs the Tauri desktop shell; the web build states this plainly.',
  },
] as const;

/** Effective binding for a catalogue entry under user overrides. */
export function effectiveHotkeyBinding(
  entry: VideoHotkey,
  overrides: Record<string, string>,
): string {
  return overrides[entry.commandId] ?? entry.defaultBinding;
}

export interface ShellBinding {
  commandId: string;
  binding: string;
  /** When-clause gating the shell command, if any. */
  whenClause?: string | undefined;
}

export interface HotkeyConflict {
  binding: string;
  /** Catalogue command ids sharing the binding. */
  videoCommandIds: string[];
  /** Shell command ids colliding, when any. */
  shellCommandIds: string[];
  /**
   * `conflict`: two video commands, or a shell command that can fire
   * while Video is active. `scoped`: shell command gated to another
   * panel, so both bindings coexist by scope.
   */
  kind: 'conflict' | 'scoped';
}

/**
 * Conflict report for the catalogue under user overrides against the
 * shell's bindings. A shell when-clause naming a different active
 * panel (and not video) makes the collision scoped, not a conflict.
 */
export function hotkeyConflicts(
  overrides: Record<string, string>,
  shellBindings: ShellBinding[],
): HotkeyConflict[] {
  const byBinding = new Map<string, string[]>();
  for (const entry of VIDEO_HOTKEYS) {
    const binding = effectiveHotkeyBinding(entry, overrides);
    if (!binding) continue;
    byBinding.set(binding, [...(byBinding.get(binding) ?? []), entry.commandId]);
  }
  const conflicts: HotkeyConflict[] = [];
  for (const [binding, videoCommandIds] of byBinding) {
    const shell = shellBindings.filter(
      (candidate) =>
        candidate.binding === binding && !videoCommandIds.includes(candidate.commandId),
    );
    const hardShell = shell.filter((candidate) => !isOtherPanelScoped(candidate.whenClause));
    const scopedShell = shell.filter((candidate) => isOtherPanelScoped(candidate.whenClause));
    if (videoCommandIds.length > 1 || hardShell.length > 0) {
      conflicts.push({
        binding,
        videoCommandIds,
        shellCommandIds: hardShell.map((candidate) => candidate.commandId),
        kind: 'conflict',
      });
    } else if (scopedShell.length > 0) {
      conflicts.push({
        binding,
        videoCommandIds,
        shellCommandIds: scopedShell.map((candidate) => candidate.commandId),
        kind: 'scoped',
      });
    }
  }
  return conflicts.sort((a, b) => a.binding.localeCompare(b.binding));
}

function isOtherPanelScoped(whenClause: string | undefined): boolean {
  if (!whenClause) return false;
  const match = /activePanelId\s*==\s*'([^']+)'/.exec(whenClause);
  return match !== null && match[1] !== 'video';
}

/** Seek target for a 0–9 percent key, or null when duration unknown. */
export function percentSeekTarget(digit: number, durationSec: number): number | null {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) return null;
  if (!Number.isFinite(durationSec) || durationSec <= 0) return null;
  return (digit / 10) * durationSec;
}

/**
 * Next index cycling through -1 (off) then 0..count-1, for subtitle
 * and audio track cycling. Returns -1 when there are no tracks.
 */
export function cycleTrackIndex(current: number | null, count: number): number {
  if (count <= 0) return -1;
  const position = current === null ? -1 : current;
  const next = position + 1;
  return next >= count ? -1 : next;
}

export const ZOOM_CYCLE = [1, 2, 4, 0.5] as const;

/** Next zoom in the VLC cycle (1× → 2× → 4× → 0.5× → 1×). */
export function nextZoom(zoom: number): number {
  const index = ZOOM_CYCLE.findIndex((preset) => Math.abs(preset - zoom) < 1e-9);
  return ZOOM_CYCLE[(index + 1) % ZOOM_CYCLE.length] ?? 1;
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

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
