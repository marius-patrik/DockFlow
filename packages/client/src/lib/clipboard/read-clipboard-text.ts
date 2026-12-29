import { deniedToast } from './denied-toast';

export async function readClipboardText(options: { quiet?: boolean } = {}): Promise<string | null> {
  if (!navigator.clipboard?.readText) {
    if (!options.quiet) deniedToast('paste');
    return null;
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    if (!options.quiet) deniedToast('paste');
    return null;
  }
}
