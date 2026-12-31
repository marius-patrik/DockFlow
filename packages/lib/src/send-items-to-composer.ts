import { type ContextDestination, useContextBus } from '@dockflow/lib/context-bus';
import type { ContextItem } from '@dockflow/lib/context-bus-core';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';

/** Attach ready-made items (+ optional instruction) and open Agent. */
export function sendItemsToComposer(
  items: ContextItem[],
  options?: { destination?: ContextDestination; message?: string },
): void {
  const bus = useContextBus.getState();
  if (options?.destination) bus.setDestination(options.destination);
  if (options?.message) bus.setPendingMessage(options.message);
  bus.addChips(items);
  getShellHost().openPanel('agent');
  window.dispatchEvent(
    new CustomEvent('dockflow:context-composer', {
      detail: { destination: options?.destination ?? bus.destination },
    }),
  );
}
