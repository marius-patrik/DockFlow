import { uniqueName } from '@dockflow/lib/smart-defaults/unique-name';

/**
 * Simple incremental naming prefill for the Explorer create dialog
 * (.agents/requirements/vscode-workbench-chrome.md): `untitled` for files,
 * `new-folder` for folders, uniquified against sibling names with no
 * extension inference. Junk sibling entries are ignored.
 */
export function incrementalName(
  kind: 'file' | 'folder',
  siblings?: readonly { name?: unknown }[] | undefined,
): string {
  const taken = (Array.isArray(siblings) ? siblings : [])
    .map((sibling) => sibling?.name)
    .filter((name): name is string => typeof name === 'string');
  return uniqueName(kind === 'file' ? 'untitled' : 'new-folder', taken);
}
