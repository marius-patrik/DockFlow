import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isTrashEntryId } from './is-trash-entry-id';
import type { TrashEntryMeta } from './trash-types';

/** Fail-closed metadata parse: a corrupt entry is invisible, never restored. */
export function parseTrashMetadata(raw: unknown): TrashEntryMeta | null {
  if (typeof raw !== 'string' || raw.length > 8192) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TrashEntryMeta>;
    if (
      !isTrashEntryId(parsed.id) ||
      typeof parsed.originalPath !== 'string' ||
      !parsed.originalPath ||
      typeof parsed.repoRoot !== 'string' ||
      !parsed.repoRoot ||
      typeof parsed.deletedAt !== 'string' ||
      (parsed.origin !== 'delete' && parsed.origin !== 'git-discard') ||
      (parsed.kind !== 'file' && parsed.kind !== 'directory' && parsed.kind !== 'symlink')
    ) {
      return null;
    }
    return parsed as TrashEntryMeta;
  } catch (error) {
    ignoreCaughtError(
      'parse trash metadata',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return null;
  }
}
