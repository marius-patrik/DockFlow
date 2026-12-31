import type { HotExit } from '@dockflow/lib/workbench-options/resolve-settings-batch3';

export function resolveHotExit(value: unknown): HotExit {
  return value === 'off' || value === 'onExitAndWindowClose' ? value : 'onExit';
}
