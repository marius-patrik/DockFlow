import type { EditorCursorStyle } from './transient-motion';

export function resolveEditorCursorStyle(value: unknown): EditorCursorStyle {
  return value === 'block' ||
    value === 'underline' ||
    value === 'line-thin' ||
    value === 'block-outline' ||
    value === 'underline-thin'
    ? value
    : 'line';
}
