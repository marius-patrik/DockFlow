import type { ClipboardCollection } from './clipboard-paste';

export function clearClipboard(collection: ClipboardCollection): ClipboardCollection {
  return { items: [], maxItems: collection.maxItems };
}
