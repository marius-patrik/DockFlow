import { BOOKMARK_NAME_MAX } from './links';

export function validateBookmarkName(name: string): { ok: boolean; error: string | null } {
  const value = name.trim();
  if (!value) return { ok: false, error: 'Enter a bookmark name.' };
  if (value.length > BOOKMARK_NAME_MAX) {
    return { ok: false, error: `Bookmark names are at most ${BOOKMARK_NAME_MAX} characters.` };
  }
  if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(value)) {
    return {
      ok: false,
      error:
        'Bookmark names begin with a letter and contain only letters, numbers and underscores.',
    };
  }
  return { ok: true, error: null };
}
