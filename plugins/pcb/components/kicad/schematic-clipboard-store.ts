import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
/**
 * Schematic clipboard transport (slice 43): the payload text form goes
 * to the system clipboard (paste across sheets, projects and browser
 * windows) and to a scoped-mirror slot, which is the fallback when
 * clipboard read permission is refused. The mirror appends the
 * server+account scope to the per-account base key (the legacy raw
 * key, adopted on first read), so one account on two servers keeps
 * two clipboard slots.
 */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { parseClipboardText } from '../../functions/schematic-clipboard';

const storageKey = (accountKey: string) => `dockflow-kicad-clipboard-${accountKey}`;

export function stashSchematicClipboard(accountKey: string, text: string): void {
  writeScopedMirror(storageKey(accountKey), text);
  void navigator.clipboard?.writeText(text).catch(() => {
    // Clipboard write refused: the localStorage slot still carries it.
  });
}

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
