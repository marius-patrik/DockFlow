import type { OpenRepositoryInParentFolders } from '@dockflow/lib/workbench-options/resolve-settings-batch5';

export function resolveOpenRepositoryInParentFolders(
  value: unknown,
): OpenRepositoryInParentFolders {
  return value === 'always' || value === 'prompt' ? value : 'never';
}
