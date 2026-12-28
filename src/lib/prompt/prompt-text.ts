import { enqueuePrompt } from './prompt-store';

/**
 * Ask for one line of text in the shared themed dialog. Resolves the
 * entered string on confirm (empty string included, like the native
 * prompt it replaces) and `null` on cancel/Escape/backdrop.
 */
export function promptText(options: {
  title: string;
  initialValue?: string;
  confirmLabel?: string;
}): Promise<string | null> {
  return enqueuePrompt(options.title, options.initialValue ?? '', options.confirmLabel);
}
