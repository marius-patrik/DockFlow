import { clampWindowRect } from './snap-rect';
import type { WindowRect } from './window-types';

/**
 * Scratchpad / special workspace (slice 6): windows sent here hide
 * away and toggle back as centred floating peers over any workspace
 * (i3/Hyprland special-workspace semantics). Pure functions; runtime
 * wiring lives in packages/client/src/lib/layout.ts. Entries persist in windows meta.
 */

export interface ScratchpadEntry {
  panelId: string;
  /** Geometry to restore when shown; null = default centred size. */
  rect: WindowRect | null;
  /** Currently shown over the active workspace. */
  shown: boolean;
}

function isRect(value: unknown): value is WindowRect {
  if (!value || typeof value !== 'object') return false;
  const rect = value as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every(
    (key) => typeof rect[key] === 'number' && Number.isFinite(rect[key]),
  );
}

/** Parse persisted scratchpad entries defensively; junk drops out. */
export function parseScratchpad(value: unknown): ScratchpadEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry): ScratchpadEntry[] => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.panelId !== 'string' || seen.has(item.panelId)) return [];
    seen.add(item.panelId);
    return [
      {
        panelId: item.panelId,
        rect: isRect(item.rect) ? item.rect : null,
        shown: item.shown === true,
      },
    ];
  });
}

/**
 * Send a panel to the scratchpad (hidden). Re-sending an existing
 * entry moves it to the end (most-recent last) and updates geometry.
 */
export function sendToScratchpad(
  entries: ScratchpadEntry[],
  panelId: string,
  rect: WindowRect | null,
): ScratchpadEntry[] {
  return [...entries.filter((entry) => entry.panelId !== panelId), { panelId, rect, shown: false }];
}

/** Remove a panel from the scratchpad entirely (back to normal). */
export function removeFromScratchpad(
  entries: ScratchpadEntry[],
  panelId: string,
): ScratchpadEntry[] {
  return entries.filter((entry) => entry.panelId !== panelId);
}

export interface ScratchpadTogglePlan {
  /** Panel to show now (null when hiding or empty). */
  show: string | null;
  /** Panels to hide now (empty when showing). */
  hide: string[];
  /** Entries to persist after this toggle. */
  entries: ScratchpadEntry[];
}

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

/** Mark one entry shown/hidden, preserving order. */
export function setScratchpadShown(
  entries: ScratchpadEntry[],
  panelId: string,
  shown: boolean,
  rect?: WindowRect | null,
): ScratchpadEntry[] {
  return entries.map((entry) =>
    entry.panelId === panelId
      ? { ...entry, shown, rect: rect === undefined ? entry.rect : rect }
      : entry,
  );
}

/**
 * Rect for showing a scratchpad window: its stored geometry clamped
 * on-screen, or a centred 75% × 75% default (special-workspace style).
 */
export function scratchpadRect(rect: WindowRect | null, viewport: WindowRect): WindowRect {
  if (rect) return clampWindowRect(rect, viewport);
  const width = Math.round(viewport.width * 0.75);
  const height = Math.round(viewport.height * 0.75);
  return {
    x: viewport.x + Math.round((viewport.width - width) / 2),
    y: viewport.y + Math.round((viewport.height - height) / 2),
    width,
    height,
  };
}
