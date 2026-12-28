/**
 * Focus policy (slice 9): proper-desktop focus modes + focus history.
 * Pure decisions; layout.ts owns pointer wiring, activation and raise.
 *
 * - click: focus changes on click only (stock desktop behaviour).
 * - sloppy: hovering a window focuses it; hovering empty desktop /
 *   chrome keeps the current focus (focus never falls to nothing).
 * - strict: hovering a window focuses it; hovering empty desktop
 *   clears focus (no window focused), like strict focus-follows-mouse.
 * Autoraise: a hover-focused floating window raises after a delay,
 * cancelled if the pointer leaves before it fires.
 */

export type WindowFocusMode = 'click' | 'sloppy' | 'strict';

export const WINDOW_FOCUS_MODES: Array<{ id: WindowFocusMode; label: string }> = [
  { id: 'click', label: 'Click to focus' },
  { id: 'sloppy', label: 'Focus follows mouse' },
  { id: 'strict', label: 'Strict focus follows mouse' },
];

export function isWindowFocusMode(value: unknown): value is WindowFocusMode {
  return WINDOW_FOCUS_MODES.some((mode) => mode.id === value);
}

export function cycleWindowFocusMode(current: WindowFocusMode): WindowFocusMode {
  const index = WINDOW_FOCUS_MODES.findIndex((mode) => mode.id === current);
  return WINDOW_FOCUS_MODES[(index + 1) % WINDOW_FOCUS_MODES.length]?.id ?? 'click';
}

/** Autoraise delay bounds (ms); 0 = raise immediately on hover focus. */
export function clampAutoRaiseDelayMs(value: unknown): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : 250;
  return Math.min(2000, Math.max(0, Math.round(number)));
}

export type HoverFocusDecision =
  { action: 'focus'; panelId: string } | { action: 'clear' } | { action: 'keep' };

/**
 * Decide what a pointer hover means. `hoveredPanelId` is the window
 * under the pointer, or null over empty desktop/chrome. Dragging
 * (tab drag, resize, text selection) never steals focus.
 */
export function decideHoverFocus(input: {
  mode: WindowFocusMode;
  hoveredPanelId: string | null;
  activePanelId: string | null;
  dragging?: boolean;
}): HoverFocusDecision {
  if (input.mode === 'click' || input.dragging) return { action: 'keep' };
  if (input.hoveredPanelId) {
    return input.hoveredPanelId === input.activePanelId
      ? { action: 'keep' }
      : { action: 'focus', panelId: input.hoveredPanelId };
  }
  return input.mode === 'strict' && input.activePanelId ? { action: 'clear' } : { action: 'keep' };
}

/** Focus history: back/forward navigation through focused panels. */
export interface FocusHistory {
  entries: string[];
  index: number;
}

export const FOCUS_HISTORY_CAP = 50;

export function emptyFocusHistory(): FocusHistory {
  return { entries: [], index: -1 };
}

/** Record a focus change; re-focusing the current entry is a no-op,
 * a new focus truncates any forward branch (browser-history rules). */
export function recordFocus(history: FocusHistory, panelId: string): FocusHistory {
  if (!panelId || history.entries[history.index] === panelId) return history;
  const entries = [...history.entries.slice(0, history.index + 1), panelId].slice(
    -FOCUS_HISTORY_CAP,
  );
  return { entries, index: entries.length - 1 };
}

/** Step back/forward, skipping entries whose panel no longer exists. */
export function stepFocusHistory(
  history: FocusHistory,
  delta: -1 | 1,
  exists: (panelId: string) => boolean,
): { history: FocusHistory; panelId: string | null } {
  let index = history.index + delta;
  while (index >= 0 && index < history.entries.length) {
    const panelId = history.entries[index];
    if (panelId && exists(panelId)) return { history: { ...history, index }, panelId };
    index += delta;
  }
  return { history, panelId: null };
}

/** Drop entries for closed panels, keeping the cursor on its entry. */
export function pruneFocusHistory(
  history: FocusHistory,
  exists: (panelId: string) => boolean,
): FocusHistory {
  const current = history.entries[history.index];
  const entries = history.entries.filter((entry) => exists(entry));
  if (entries.length === history.entries.length) return history;
  const index = current ? entries.lastIndexOf(current) : -1;
  return { entries, index: index >= 0 ? index : entries.length - 1 };
}
