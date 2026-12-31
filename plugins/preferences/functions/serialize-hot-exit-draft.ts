import { HOT_EXIT_MAX_BYTES } from './hot-exit-draft';

export function serializeHotExitDraft(content: string, now: number): string | null {
  if (content.length > HOT_EXIT_MAX_BYTES) return null;
  return JSON.stringify({ content, savedAt: now });
}
