import {
  ARCHIVE_MAX_FILE_BYTES,
  ARCHIVE_MAX_FILES,
  ARCHIVE_MAX_TOTAL_BYTES,
  type ArchiveEntryCheck,
} from './project-archive';
import { safeArchivePath } from './safe-archive-path';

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
