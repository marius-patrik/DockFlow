import { CLIPBOARD_FORMAT_PREFERENCE } from './file-formats';

export function preferredClipboardFormat(available: readonly string[]): string | null {
  const normalised = available.map((type) => type.toLowerCase().split(';')[0]?.trim());
  for (const preferred of CLIPBOARD_FORMAT_PREFERENCE) {
    if (normalised.includes(preferred)) return preferred;
  }
  return null;
}
