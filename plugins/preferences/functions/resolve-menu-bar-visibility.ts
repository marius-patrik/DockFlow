/**
 * `window.menuBarVisibility` resolved with the stock fallback
 * (.agents/requirements/vscode-workbench-chrome.md): classic row of menus,
 * compact single hamburger menu, toggle (Alt shows/hides), hidden.
 * Junk/missing values resolve to `classic`, today's behaviour.
 */
export type MenuBarVisibility = 'classic' | 'compact' | 'toggle' | 'hidden';

export function resolveMenuBarVisibility(value: unknown): MenuBarVisibility {
  return value === 'compact' || value === 'toggle' || value === 'hidden' ? value : 'classic';
}
