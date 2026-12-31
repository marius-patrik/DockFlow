import type { ContextTarget } from '@/lib/context-target';
import { openPanel } from '@/lib/layout';
import { captureContext } from './capture-context';
import { type ContextDestination, useContextBus } from './context-bus';

/** Capture a target and open the Agent composer with its chips attached. */
export async function sendTargetToComposer(
  target: ContextTarget,
  destination?: ContextDestination,
): Promise<number> {
  const items = await captureContext(target);
  if (items.length === 0) return 0;
  const bus = useContextBus.getState();
  if (destination) bus.setDestination(destination);
  bus.addChips(items);
  openPanel('agent');
  window.dispatchEvent(
    new CustomEvent('dockflow:context-composer', {
      detail: { destination: destination ?? bus.destination },
    }),
  );
  return items.length;
}
