/**
 * `workbench.editorActionsLocation` resolved with the stock fallback
 * (docs/plans/vscode-workbench-chrome-2.md): `default` is the global
 * toolbar with per-panel fallback, `titleBar` keeps panel actions in
 * the global toolbar only, `hidden` hides editor actions in both
 * surfaces. Junk/missing values resolve to `default`.
 */
export type EditorActionsLocation = 'default' | 'titleBar' | 'hidden';

export function resolveEditorActionsLocation(value: unknown): EditorActionsLocation {
  return value === 'titleBar' || value === 'hidden' ? value : 'default';
}
