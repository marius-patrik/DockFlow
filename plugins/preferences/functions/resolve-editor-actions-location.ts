import type { EditorActionsLocation } from '@dockflow/lib/workbench-options/resolve-settings-batch3';

export function resolveEditorActionsLocation(value: unknown): EditorActionsLocation {
  return value === 'titleBar' || value === 'hidden' ? value : 'default';
}
