/**
 * `window.customTitleBarVisibility` resolved with the stock fallback
 * (.agents/requirements/vscode-workbench-behaviour.md): `auto` shows the title
 * bar, `never` hides it, `windowed` hides it while fullscreen.
 * Junk/missing values resolve to `auto`.
 */
export type CustomTitleBarVisibility = 'auto' | 'never' | 'windowed';

export function resolveCustomTitleBarVisibility(value: unknown): CustomTitleBarVisibility {
  return value === 'never' || value === 'windowed' ? value : 'auto';
}
