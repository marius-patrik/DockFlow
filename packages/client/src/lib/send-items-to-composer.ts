import type { ContextItem } from '@/lib/context-bus-core';
import { openPanel } from '@/lib/layout';
import { type ContextDestination, useContextBus } from './context-bus';

/** Attach ready-made items (+ optional instruction) and open Agent. */
export function sendItemsToComposer(
  items: ContextItem[],
  options?: { destination?: ContextDestination; message?: string },
): void {
  const bus = useContextBus.getState();
  if (options?.destination) bus.setDestination(options.destination);
  if (options?.message) bus.setPendingMessage(options.message);
  bus.addChips(items);
  openPanel('agent');
  window.dispatchEvent(
    new CustomEvent('dockflow:context-composer', {
      detail: { destination: options?.destination ?? bus.destination },
    }),
  );
}
