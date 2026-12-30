import { focusHandlers } from './omnibar';

/** Focus + select the omnibar input. False when no placement is mounted
 * (hidden), in which case callers fall back to the palette. */
export function focusOmnibar(): boolean {
  const handler = focusHandlers[focusHandlers.length - 1];
  if (!handler) return false;
  handler();
  return true;
}
