import type { TouchMode } from './resolve-touch-mode';

/** Whether touch targets apply for a choice + primary pointer. */
export function touchModeApplies(mode: TouchMode, coarsePointer: boolean): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return coarsePointer;
}
