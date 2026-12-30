/**
 * VS Code settings batch 3 (.agents/requirements/vscode-settings-batch3.md):
 * panel alignment, preferred colour themes, editor actions location,
 * terminal tabs, hot exit. Pure resolvers; junk resolves to the stock
 * Dockflow default, never throws.
 */

export type PanelAlignment = 'left' | 'center' | 'right' | 'justify';

export function resolvePanelAlignment(value: unknown): PanelAlignment {
  return value === 'left' || value === 'center' || value === 'right' ? value : 'justify';
}

export type EditorActionsLocation = 'default' | 'titleBar' | 'hidden';

export function resolveEditorActionsLocation(value: unknown): EditorActionsLocation {
  return value === 'titleBar' || value === 'hidden' ? value : 'default';
}

export type HotExit = 'off' | 'onExit' | 'onExitAndWindowClose';

export function resolveHotExit(value: unknown): HotExit {
  return value === 'off' || value === 'onExitAndWindowClose' ? value : 'onExit';
}

/** Only `off` prompts before leaving with dirty editors. */
export function hotExitPromptsOnLeave(value: unknown, dirtyCount: number): boolean {
  return resolveHotExit(value) === 'off' && dirtyCount > 0;
}

export const DEFAULT_PREFERRED_DARK_THEME = 'Default Dark Modern';
export const DEFAULT_PREFERRED_LIGHT_THEME = 'Default Light Modern';

export function resolvePreferredThemeName(value: unknown, mode: 'dark' | 'light'): string {
  const fallback = mode === 'dark' ? DEFAULT_PREFERRED_DARK_THEME : DEFAULT_PREFERRED_LIGHT_THEME;
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

/**
 * Mode a preferred theme name implies: names containing "light"
 * resolve light, "dark" resolve dark, anything else defers to the
 * OS scheme (`systemMode`).
 */
export function preferredThemeMode(name: string, systemMode: 'dark' | 'light'): 'dark' | 'light' {
  const lower = name.toLowerCase();
  if (lower.includes('light')) return 'light';
  if (lower.includes('dark')) return 'dark';
  return systemMode;
}

export function resolveTerminalTabsEnabled(value: unknown): boolean {
  return value !== false;
}
