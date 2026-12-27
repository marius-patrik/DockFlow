/**
 * `window.titleBarStyle` resolved with the stock fallback
 * (docs/plans/vscode-workbench-chrome-2.md): `custom` renders the
 * Dockflow title bar, `native` hides it (the window frame owns it).
 * Junk/missing values resolve to `custom`.
 */
export type TitleBarStyle = 'custom' | 'native';

export function resolveTitleBarStyle(value: unknown): TitleBarStyle {
  return value === 'native' ? 'native' : 'custom';
}
