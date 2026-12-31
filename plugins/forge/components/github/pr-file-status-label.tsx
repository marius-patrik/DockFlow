import type { Translate } from './pr-files';

/** Localise a GitHub file-status value; unknown values pass through raw. */
export function prFileStatusLabel(t: Translate, value: string) {
  const known: Record<string, string> = {
    added: 'Added',
    modified: 'Modified',
    removed: 'Removed',
    renamed: 'Renamed',
    copied: 'Copied',
    changed: 'Changed',
    unchanged: 'Unchanged',
  };
  const key = known[value];
  return key ? t(`repository.prFiles.status${key}`) : value;
}
