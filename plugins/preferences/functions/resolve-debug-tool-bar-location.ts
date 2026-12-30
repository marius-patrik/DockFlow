import type { DebugToolBarLocation } from './resolve-settings-batch5';

export function resolveDebugToolBarLocation(value: unknown): DebugToolBarLocation {
  return value === 'docked' || value === 'commandCenter' || value === 'hidden' ? value : 'floating';
}
