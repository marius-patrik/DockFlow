import { isRtlCharacter } from './is-rtl-character';

/**
 * Logical caret movement across bidirectional runs: visual left/right
 * maps to logical next/previous depending on the run at the caret.
 */
export function moveCaretBidi(text: string, offset: number, direction: 'left' | 'right'): number {
  const at = text[Math.min(offset, text.length - 1)] ?? '';
  const rtl = isRtlCharacter(at);
  const logical = direction === 'right' ? (rtl ? -1 : 1) : rtl ? 1 : -1;
  return Math.max(0, Math.min(text.length, offset + logical));
}
