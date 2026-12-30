import type { OpenRepositoryInParentFolders } from './resolve-settings-batch5';

export function resolveOpenRepositoryInParentFolders(
  value: unknown,
): OpenRepositoryInParentFolders {
  return value === 'always' || value === 'prompt' ? value : 'never';
}
