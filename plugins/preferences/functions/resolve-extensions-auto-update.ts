import type { ExtensionsAutoUpdate } from '@dockflow/lib/workbench-options/resolve-settings-batch4';

export function resolveExtensionsAutoUpdate(value: unknown): ExtensionsAutoUpdate {
  if (value === false || value === 'false') return 'false';
  if (value === 'onlyEnabledExtensions') return 'onlyEnabledExtensions';
  return 'true';
}
