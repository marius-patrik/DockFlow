import type { EditorCursorBlinking } from './transient-motion';

export function resolveEditorCursorBlinking(value: unknown): EditorCursorBlinking {
  return value === 'blink' || value === 'phase' || value === 'expand' || value === 'solid'
    ? value
    : 'smooth';
}
