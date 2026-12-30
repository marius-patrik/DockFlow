export const ARCHIVE_MAX_FILES = 1000;

export const ARCHIVE_MAX_TOTAL_BYTES = 64 * 1024 * 1024;

export const ARCHIVE_MAX_FILE_BYTES = 16 * 1024 * 1024;

export interface ArchiveEntryCheck {
  ok: boolean;
  errors: string[];
}
