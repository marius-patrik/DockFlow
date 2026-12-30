import type { EditorActionsLocation } from './resolve-settings-batch3';

export function resolveEditorActionsLocation(value: unknown): EditorActionsLocation {
  return value === 'titleBar' || value === 'hidden' ? value : 'default';
}
