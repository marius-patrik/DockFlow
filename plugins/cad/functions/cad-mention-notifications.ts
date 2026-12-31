import type { CadCollaborationState } from './collaboration';

/** Mention notifications for one account across comments + replies. */
export function cadMentionNotifications(
  state: CadCollaborationState,
  user: { id: string; email?: string | null; name?: string | null },
): { commentId: string; authorName: string; body: string; createdAt: string }[] {
  const handles = new Set(
    [user.email?.toLowerCase(), user.name?.toLowerCase().replace(/\s+/g, '')].filter(
      (h): h is string => !!h,
    ),
  );
  const out: { commentId: string; authorName: string; body: string; createdAt: string }[] = [];
  for (const comment of state.comments) {
    for (const item of [comment, ...comment.replies]) {
      if (item.authorId === user.id) continue;
      if (item.mentions.some((m) => handles.has(m))) {
        out.push({
          commentId: comment.id,
          authorName: item.authorName,
          body: item.body,
          createdAt: item.createdAt,
        });
      }
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
