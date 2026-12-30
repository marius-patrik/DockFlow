import type { ClipboardCollection } from './clipboard-paste';

export function pasteAllClipboard(collection: ClipboardCollection): string {
  return [...collection.items]
    .reverse()
    .map((item) => item.text)
    .join('\n');
}
