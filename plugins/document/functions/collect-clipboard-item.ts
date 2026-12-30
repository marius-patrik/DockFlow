import type { ClipboardCollection, ClipboardItem } from './clipboard-paste';

/** Collect: newest first, exact duplicates move to the front. */
export function collectClipboardItem(
  collection: ClipboardCollection,
  item: ClipboardItem,
): ClipboardCollection {
  const text = item.text;
  if (!text) return collection;
  const rest = collection.items.filter((entry) => entry.text !== text);
  return { ...collection, items: [{ ...item, text }, ...rest].slice(0, collection.maxItems) };
}
