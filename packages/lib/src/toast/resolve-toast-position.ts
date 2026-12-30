/**
 * Toast stack placement (STYLING-ENGINE §R). The setting is theme-managed
 * so profiles ship their platform convention as data (macOS top-right,
 * Windows/VS Code bottom-right); applySettings stamps it as
 * html[data-toast-position] and index.css positions the viewport.
 */
export type ToastPosition =
  'bottom-right' | 'bottom-left' | 'bottom-centre' | 'top-right' | 'top-left' | 'top-centre';

export const TOAST_POSITIONS: readonly ToastPosition[] = [
  'bottom-right',
  'bottom-left',
  'bottom-centre',
  'top-right',
  'top-left',
  'top-centre',
];

export function resolveToastPosition(value: unknown): ToastPosition {
  return TOAST_POSITIONS.includes(value as ToastPosition)
    ? (value as ToastPosition)
    : 'bottom-right';
}
