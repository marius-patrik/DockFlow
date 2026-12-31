import type { SavedReply } from '@dockflow/lib/github-issue-relations';

export function removeSavedReply(replies: SavedReply[], id: string): SavedReply[] {
  return replies.filter((item) => item.id !== id);
}
