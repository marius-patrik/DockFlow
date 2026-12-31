import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  SAVED_REPLIES_LIMIT,
  SAVED_REPLY_BODY_LIMIT,
  type SavedReply,
} from '@dockflow/lib/github-issue-relations';

/** Parse persisted saved replies, dropping malformed entries. */
export function parseSavedReplies(raw: string | null): SavedReply[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedReply =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as SavedReply).id === 'string' &&
          typeof (item as SavedReply).name === 'string' &&
          typeof (item as SavedReply).body === 'string' &&
          (item as SavedReply).name.trim().length > 0 &&
          (item as SavedReply).body.trim().length > 0,
      )
      .slice(0, SAVED_REPLIES_LIMIT)
      .map((item) => ({
        id: item.id,
        name: item.name.trim().slice(0, 80),
        body: item.body.slice(0, SAVED_REPLY_BODY_LIMIT),
      }));
  } catch (error) {
    ignoreCaughtError(
      'parse saved replies',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}
