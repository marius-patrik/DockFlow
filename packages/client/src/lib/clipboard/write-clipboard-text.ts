import type { WriteOptions } from './clipboard-types';
import { deniedToast } from './denied-toast';
import { execCommandCopy } from './exec-command-copy';
import { recordClipboard } from './record-clipboard';

export async function writeClipboardText(
  text: string,
  options: WriteOptions = {},
): Promise<boolean> {
  let ok = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = execCommandCopy(text);
    }
  } else {
    ok = execCommandCopy(text);
  }
  if (ok) {
    if (options.history !== false) recordClipboard({ text }, options.source);
  } else if (!options.quiet) {
    deniedToast('copy');
  }
  return ok;
}
