import { enqueuePrompt, type PromptOptions } from './prompt-store';
import { enqueuePrompt, type PromptOptions } from '@dockflow/lib/prompt/prompt-store';

export type { PromptOptions };

/**
 * Ask for one line of text in the shared themed dialog. Resolves the
 * entered string on confirm (empty string included, like the native
 * prompt it replaces) and `null` on cancel/Escape/backdrop.
 */
export function promptText(options: PromptOptions): Promise<string | null> {
  return enqueuePrompt(options);
}
