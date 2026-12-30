import {
  SAVED_REPLIES_LIMIT,
  SAVED_REPLY_BODY_LIMIT,
  type SavedReply,
} from '@dockflow/lib/github-issue-relations';

/** Insert or replace (by id, else by case-insensitive name) a reply. */
export function upsertSavedReply(replies: SavedReply[], reply: SavedReply): SavedReply[] {
  const name = reply.name.trim().slice(0, 80);
  const body = reply.body.slice(0, SAVED_REPLY_BODY_LIMIT);
  if (!name || !body.trim()) return replies;
  const index = replies.findIndex(
    (item) => item.id === reply.id || item.name.toLowerCase() === name.toLowerCase(),
  );
  const next = [...replies];
  if (index >= 0) next[index] = { id: replies[index]?.id ?? '', name, body };
  else next.push({ id: reply.id, name, body });
  return next.slice(0, SAVED_REPLIES_LIMIT);
}
