import type { DebugOpenDebug } from '@dockflow/lib/workbench-options/resolve-settings-batch5';

export function resolveDebugOpenDebug(value: unknown): DebugOpenDebug {
  return value === 'never' || value === 'openOnFirstSessionStart' || value === 'openOnSessionStart'
    ? value
    : 'openOnDebugBreak';
}
