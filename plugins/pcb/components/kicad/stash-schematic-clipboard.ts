import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { storageKey } from './schematic-clipboard-store-storage-key';

export function stashSchematicClipboard(accountKey: string, text: string): void {
  writeScopedMirror(storageKey(accountKey), text);
  void navigator.clipboard?.writeText(text).catch(() => {
    // Clipboard write refused: the localStorage slot still carries it.
  });
}
