import { capContextItem } from './cap-context-item';
import { contextBodyBytes } from './context-body-bytes';
import { CONTEXT_SEND_CAP_BYTES, type ContextItem } from './context-bus-core';

export function capContextItems(items: ContextItem[]): ContextItem[] {
  const capped = items.map((item) => capContextItem(item));
  let total = capped.reduce((sum, item) => sum + contextBodyBytes(item.body), 0);
  // Shrink from the largest item until the whole send fits.
  while (total > CONTEXT_SEND_CAP_BYTES && capped.length > 0) {
    const largest = capped.reduce((a, b) =>
      contextBodyBytes(a.body) >= contextBodyBytes(b.body) ? a : b,
    );
    const excess = total - CONTEXT_SEND_CAP_BYTES;
    const nextCap = Math.max(1024, contextBodyBytes(largest.body) - excess);
    const index = capped.indexOf(largest);
    capped[index] = capContextItem({ ...largest, truncated: undefined }, nextCap);
    const nextTotal = capped.reduce((sum, item) => sum + contextBodyBytes(item.body), 0);
    if (nextTotal >= total) break;
    total = nextTotal;
  }
  return capped;
}
