import { type PromptRequest, queue } from './prompt-store';

export function currentPrompt(): PromptRequest | null {
  return queue[0] ?? null;
}
