/**
 * `window.titleBarStyle` resolved with the stock fallback
 * (docs/plans/vscode-workbench-chrome-2.md,
 * docs/plans/vscode-settings-batch2.md): `custom` renders the
 * Dockflow title bar, `native` hides it so the OS / browser chrome
 * is the title bar. Composes with `window.customTitleBarVisibility`
 * — either one hiding wins. Junk/missing values resolve to `custom`.
 */
export type TitleBarStyle = 'custom' | 'native';

export function resolveTitleBarStyle(value: unknown): TitleBarStyle {
  return value === 'native' ? 'native' : 'custom';
}
