import { type PromptRequest } from './prompt-store';
import { queue } from '@dockflow/server/video-convert/part-01';

export function currentPrompt(): PromptRequest | null {
  return queue[0] ?? null;
}
