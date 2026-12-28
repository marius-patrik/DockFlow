/**
 * Touch density choice (appearance.touchMode, UX checklist §6,
 * TODO row 41): `auto` follows the primary pointer — coarse
 * (touch) pointers get the 44px targets, fine pointers keep the
 * chosen density — while `on`/`off` pin the choice. Legacy boolean
 * values migrate: true was pinned on, false was pinned off.
 */
export type TouchMode = 'auto' | 'on' | 'off';

/** Sanitised touch-mode choice; junk/missing follows the pointer. */
export function resolveTouchMode(value: unknown): TouchMode {
  if (value === true || value === 'on') return 'on';
  if (value === false || value === 'off') return 'off';
  return 'auto';
}
