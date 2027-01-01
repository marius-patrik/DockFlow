/**
 * VS Code settings batch 5 (.agents/requirements/vscode-settings-batch5.md):
 * parent-folder repo discovery, debug toolbar/open behaviour,
 * workspace trust, remote port forwarding, inline agent, simple file
 * dialog. Pure resolvers; junk resolves to the stock default, never
 * throws. Surfaces that do not exist yet (debug session, trust prompt,
 * port forwarding, inline agent, simple dialog) read the resolved
 * data-* contract on <html> when they land — same pattern as batch 4
 * telemetry/update/extensions.
 */
export type OpenRepositoryInParentFolders = 'never' | 'always' | 'prompt';

export type DebugToolBarLocation = 'floating' | 'docked' | 'commandCenter' | 'hidden';

export type DebugOpenDebug =
  'never' | 'openOnDebugBreak' | 'openOnFirstSessionStart' | 'openOnSessionStart';
