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

export type HoverFocusDecision =
  { action: 'focus'; panelId: string } | { action: 'clear' } | { action: 'keep' };

/** Focus history: back/forward navigation through focused panels. */
export interface FocusHistory {
  entries: string[];
  index: number;
}

export const FOCUS_HISTORY_CAP = 50;
