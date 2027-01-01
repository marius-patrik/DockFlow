/**
 * VS Code settings batch 5 (.agents/requirements/vscode-settings-batch5.md):
 * parent-folder repo discovery, debug toolbar/open behaviour,
 * workspace trust, remote port forwarding, inline agent, git blame
 * editor decoration, simple file dialog. Pure resolvers; junk
 * resolves to the stock default, never throws. Surfaces that do not
 * exist yet (debug session, trust prompt,
 * port forwarding, inline agent, simple dialog) read the resolved
 * data-* contract on <html> when they land — same pattern as batch 4
 * telemetry/update/extensions.
 */
export type OpenRepositoryInParentFolders = 'never' | 'always' | 'prompt';
export function resolveOpenRepositoryInParentFolders(
  value: unknown,
): OpenRepositoryInParentFolders {
  return value === 'always' || value === 'prompt' ? value : 'never';
}

export type DebugToolBarLocation = 'floating' | 'docked' | 'commandCenter' | 'hidden';
export function resolveDebugToolBarLocation(value: unknown): DebugToolBarLocation {
  return value === 'docked' || value === 'commandCenter' || value === 'hidden' ? value : 'floating';
}

export type DebugOpenDebug =
  'never' | 'openOnDebugBreak' | 'openOnFirstSessionStart' | 'openOnSessionStart';
export function resolveDebugOpenDebug(value: unknown): DebugOpenDebug {
  return value === 'never' || value === 'openOnFirstSessionStart' || value === 'openOnSessionStart'
    ? value
    : 'openOnDebugBreak';
}

/** Workspace trust master switch; VS Code default on. */
export function resolveWorkspaceTrustEnabled(value: unknown): boolean {
  return value !== false;
}

/** Remote auto port forwarding; VS Code default on. */
export function resolveAutoForwardPorts(value: unknown): boolean {
  return value !== false;
}

/** Inline agent master switch; VS Code default on. */
export function resolveInlineAgentEnabled(value: unknown): boolean {
  return value !== false;
}

/** Simple file dialog; VS Code default off (native dialog). */
export function resolveSimpleDialogEnable(value: unknown): boolean {
  return value === true;
}

/** Git blame editor decoration; VS Code default off. */
export function resolveGitBlameEditorDecoration(value: unknown): boolean {
  return value === true;
}
