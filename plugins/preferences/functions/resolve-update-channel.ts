import type { UpdateChannel } from '@dockflow/lib/workbench-options/resolve-settings-batch4';

export function resolveUpdateChannel(value: unknown): UpdateChannel {
  return value === 'none' || value === 'insider' ? value : 'stable';
}
