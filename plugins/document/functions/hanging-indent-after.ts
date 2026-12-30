import { HANGING_INDENT_CM } from './keyboard-shortcuts';

export function hangingIndentAfter(currentCm: number | null, remove: boolean): number | null {
  if (remove) return null;
  return currentCm === HANGING_INDENT_CM ? null : HANGING_INDENT_CM;
}
