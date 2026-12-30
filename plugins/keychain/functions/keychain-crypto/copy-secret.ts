import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';

let clipboardTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Copy a secret and clear the clipboard after `clearAfterSeconds`
 * (0 = never). Before clearing we try to read the clipboard back and only
 * clear when it still holds our secret, so a later user copy survives;
 * when read-back is denied we clear unconditionally (security-first).
 */
export async function copySecret(text: string, clearAfterSeconds: number): Promise<void> {
  // Through the clipboard API with history disabled: secrets must never
  // land in clipboard history (localStorage/Postgres).
  const { writeClipboardText, readClipboardText } = await import('@dockflow/lib/clipboard');
  await writeClipboardText(text, { history: false, quiet: true });
  if (clipboardTimer) clearTimeout(clipboardTimer);
  if (clearAfterSeconds <= 0) return;
  clipboardTimer = setTimeout(() => {
    void (async () => {
      const current = await readClipboardText({ quiet: true }).catch((error) => {
        ignoreCaughtError(
          'read clipboard back before clearing',
          error,
          'read-back denial falls through to clearing unconditionally',
        );
        return null;
      });
      if (current !== null && current !== text) return;
      // Read-back denied (null): fall through and clear anyway.
      await writeClipboardText('', { history: false, quiet: true }).catch((error) => {
        reportCaughtError('clear copied secret from clipboard', error);
      });
    })();
  }, clearAfterSeconds * 1000);
}
