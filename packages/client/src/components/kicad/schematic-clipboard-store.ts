import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
/**
 * Schematic clipboard transport (slice 43): the payload text form goes
 * to the system clipboard (paste across sheets, projects and browser
 * windows) and to a per-account localStorage slot, which is the
 * fallback when clipboard read permission is refused.
 */
import { parseClipboardText } from '@/lib/kicad/schematic-clipboard';

const storageKey = (accountKey: string) => `dockflow-kicad-clipboard-${accountKey}`;

export function stashSchematicClipboard(accountKey: string, text: string): void {
  try {
    localStorage.setItem(storageKey(accountKey), text);
  } catch {
    // Storage full/blocked: the system clipboard still carries it.
  }
  void navigator.clipboard?.writeText(text).catch(() => {
    // Clipboard write refused: the localStorage slot still carries it.
  });
}

export async function fetchSchematicClipboard(accountKey: string): Promise<string | null> {
  try {
    const text = await navigator.clipboard?.readText();
    if (text && parseClipboardText(text)) return text;
  } catch {
    // Clipboard read refused: fall through to the per-account slot.
  }
  try {
    const text = localStorage.getItem(storageKey(accountKey));
    return text && parseClipboardText(text) ? text : null;
  } catch (error) {
    ignoreCaughtError(
      'read schematic clipboard slot',
      error,
      'unavailable storage reads as no stored schematic clipboard',
    );
    return null;
  }
}
