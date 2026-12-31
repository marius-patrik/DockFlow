import { setContextKey } from '@dockflow/lib/keybinding-when/context-keys';

export interface ShellContextState {
  hiddenRegions: readonly string[];
  zenMode: boolean;
  secondaryOpen: boolean;
  secondarySidebarOpen: boolean;
  activePanelId: string | null;
  panelIds: readonly string[];
}

/**
 * Publish the shell's when-clause context keys (VS Code names where
 * they exist). Called on every keydown before dispatch so values are
 * always current; `target` is the keydown event target.
 */
export function publishShellContextKeys(
  state: ShellContextState,
  target: { closest: (selector: string) => unknown } | null,
): void {
  const hidden = (region: string) => state.zenMode || state.hiddenRegions.includes(region);
  setContextKey('sideBarVisible', !hidden('sidebar'));
  setContextKey('statusBarVisible', !hidden('statusbar'));
  setContextKey('titleBarVisible', !hidden('titlebar'));
  setContextKey('panelVisible', state.secondaryOpen);
  setContextKey('auxiliaryBarVisible', state.secondarySidebarOpen);
  setContextKey('zenMode', state.zenMode);
  setContextKey('activePanelId', state.activePanelId ?? undefined);
  setContextKey('openPanelIds', [...state.panelIds]);
  setContextKey('editorTextFocus', Boolean(target?.closest('.monaco-editor')));
  // VS Code parity: f7/shift+f7 step through changes inside a diff
  // editor (diffReview) and through symbol highlights outside one
  // (wordHighlight); isInDiffEditor is what separates the two claims.
  setContextKey('isInDiffEditor', Boolean(target?.closest('.monaco-diff-editor')));
  setContextKey(
    'inputFocus',
    Boolean(target?.closest('input, textarea, [contenteditable="true"]')),
  );
  setContextKey('terminalFocus', Boolean(target?.closest('.xterm')));
}
