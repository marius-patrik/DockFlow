/**
 * `workbench.editorShowTabs` resolved with the stock fallback
 * (docs/plans/vscode-workbench-chrome-2.md): `multiple` shows every
 * tab, `single` only the active tab (pinned tabs stay), `none`
 * hides the tab strip. Junk/missing values resolve to `multiple`.
 */
export type EditorShowTabs = 'multiple' | 'single' | 'none';

export function resolveEditorShowTabs(value: unknown): EditorShowTabs {
  return value === 'single' || value === 'none' ? value : 'multiple';
}
