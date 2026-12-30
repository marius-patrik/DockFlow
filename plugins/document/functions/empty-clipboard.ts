import type { ClipboardCollection } from './clipboard-paste';

export function emptyClipboard(maxItems = 24): ClipboardCollection {
  return { items: [], maxItems: Math.max(1, Math.min(200, Math.floor(maxItems) || 24)) };
}
