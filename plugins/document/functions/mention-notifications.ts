import type { MentionNotification } from './collaboration';

/** @mentions in a comment body (Word: mention assigns + notifies). */
export function mentionNotifications(
  commentId: string,
  body: string,
  now: number,
): MentionNotification[] {
  const names = [...body.matchAll(/@([\p{L}\p{N}._-]+)/gu)].map((m) => m[1] as string);
  return [...new Set(names)].map((mentioned) => ({
    commentId,
    mentioned,
    assignedTask: true,
    at: now,
  }));
}
