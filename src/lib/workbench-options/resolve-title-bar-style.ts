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
 * `window.titleBarStyle` resolved with the stock fallback
 * (docs/plans/vscode-workbench-chrome-2.md,
 * docs/plans/vscode-settings-batch2.md): `custom` renders/shows
 * Dockflow's title bar chrome, `native` hides it (the window frame /
 * OS / browser chrome is the title bar). Composes with
 * `window.customTitleBarVisibility` — either one hiding wins.
 * Junk/missing values resolve to `custom`.
 * docs/plans/vscode-settings-batch2.md): `custom` renders the
 * Dockflow title bar, `native` hides it so the OS / browser chrome
 * is the title bar. Composes with `window.customTitleBarVisibility`
 * — either one hiding wins. Junk/missing values resolve to `custom`.
