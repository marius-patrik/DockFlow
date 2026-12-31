import type { ContextItem } from '@dockflow/lib/context-bus-core';
import { capContextItems, isSensitiveContextItem } from '@dockflow/lib/context-bus-core';
import type { ContextTarget } from '@dockflow/lib/context-target';
import { producers } from './context-bus';

export async function captureContext(target: ContextTarget): Promise<ContextItem[]> {
  for (const producer of producers.values()) {
    if (!producer.targetTypes.includes(target.type)) continue;
    const items = await producer.capture(target);
    if (items && items.length > 0) {
      return capContextItems(items.filter((item) => !isSensitiveContextItem(item)));
    }
  }
  return [];
}
