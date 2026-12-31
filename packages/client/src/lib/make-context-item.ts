import type { ContextItem } from './context-bus-core';

export function makeContextItem(
  partial: Omit<ContextItem, 'id' | 'capturedAt'> & { id?: string | undefined },
): ContextItem {
  return {
    ...partial,
    id: partial.id ?? crypto.randomUUID(),
    capturedAt: new Date().toISOString(),
  };
}
