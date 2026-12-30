import type { SavedReply } from './github-issue-relations';

export function removeSavedReply(replies: SavedReply[], id: string): SavedReply[] {
  return replies.filter((item) => item.id !== id);
}
