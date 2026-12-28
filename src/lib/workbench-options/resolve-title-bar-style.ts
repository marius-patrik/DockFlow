/**
 * `window.titleBarStyle` (docs/plans/vscode-settings-batch2.md):
 * `custom` shows Dockflow's titlebar chrome, `native` hides it so the
 * OS / browser chrome is the title bar. Composes with
 * `window.customTitleBarVisibility` — either one hiding wins. Junk
 * resolves to `custom`.
 */
export type TitleBarStyle = 'custom' | 'native';

export function resolveTitleBarStyle(value: unknown): TitleBarStyle {
  return value === 'native' ? 'native' : 'custom';
}
