import type { DebugOpenDebug } from './resolve-settings-batch5';

export function resolveDebugOpenDebug(value: unknown): DebugOpenDebug {
  return value === 'never' || value === 'openOnFirstSessionStart' || value === 'openOnSessionStart'
    ? value
    : 'openOnDebugBreak';
}
