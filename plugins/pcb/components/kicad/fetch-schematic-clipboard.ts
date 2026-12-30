import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { parseClipboardText } from '../../functions/parse-clipboard-text';
import { storageKey } from './schematic-clipboard-store-storage-key';

export async function fetchSchematicClipboard(accountKey: string): Promise<string | null> {
  try {
    const text = await navigator.clipboard?.readText();
    if (text && parseClipboardText(text)) return text;
  } catch {
    // Clipboard read refused: fall through to the scoped slot.
  }
  const text = readScopedMirror(storageKey(accountKey));
  return text && parseClipboardText(text) ? text : null;
}
