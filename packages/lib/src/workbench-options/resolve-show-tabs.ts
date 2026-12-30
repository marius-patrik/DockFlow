/**
 * `workbench.editor.showTabs` (.agents/requirements/vscode-settings-batch2.md):
 * `multiple` is the stock tab bar, `single` shows only each group's
 * active tab, `none` hides tab bars entirely. Applied as
 * `data-show-tabs` on the document element; CSS lives in index.css.
 * Junk resolves to `multiple`.
 */
export type ShowTabs = 'multiple' | 'single' | 'none';

export function resolveShowTabs(value: unknown): ShowTabs {
  return value === 'single' || value === 'none' ? value : 'multiple';
}
