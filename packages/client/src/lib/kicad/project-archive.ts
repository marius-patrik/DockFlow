/**
 * Project archive safety (parity §1 Archive/Unarchive): the path policy
 * every zip entry passes before it is written or read back. Entries stay
 * inside the project directory — no absolute paths, no `..` segments, no
 * drive letters or backslash separators — and the archive is capped so a
 * hostile zip cannot expand without bound.
 */

export const ARCHIVE_MAX_FILES = 1000;
export const ARCHIVE_MAX_TOTAL_BYTES = 64 * 1024 * 1024;
export const ARCHIVE_MAX_FILE_BYTES = 16 * 1024 * 1024;

/** Normalised in-archive path, or null when the entry is unsafe. */
export function safeArchivePath(path: string): string | null {
  if (!path || path.includes('\\') || path.includes('\0')) return null;
  if (path.startsWith('/') || /^[a-zA-Z]:/.test(path)) return null;
  const segments = path.split('/').filter((segment) => segment !== '' && segment !== '.');
  if (segments.length === 0 || segments.some((segment) => segment === '..')) return null;
  return segments.join('/');
}

export interface ArchiveEntryCheck {
  ok: boolean;
  errors: string[];
}

/** Validate a whole entry set against the archive caps and path policy. */
export function checkArchiveEntries(
  entries: Array<{ path: string; bytes: number }>,
): ArchiveEntryCheck {
  const errors: string[] = [];
  if (entries.length > ARCHIVE_MAX_FILES) {
    errors.push(`too many files: ${entries.length} > ${ARCHIVE_MAX_FILES}`);
  }
  let total = 0;
  const seen = new Set<string>();
  for (const entry of entries) {
    const safe = safeArchivePath(entry.path);
    if (!safe) errors.push(`unsafe path: ${entry.path}`);
    else if (seen.has(safe)) errors.push(`duplicate path: ${safe}`);
    else seen.add(safe);
    if (entry.bytes > ARCHIVE_MAX_FILE_BYTES) errors.push(`file too large: ${entry.path}`);
    total += entry.bytes;
  }
  if (total > ARCHIVE_MAX_TOTAL_BYTES) errors.push(`archive too large: ${total} bytes`);
  return { ok: errors.length === 0, errors };
}
