import type { SiblingEntry } from './suggest-file-name';
import { uniqueName } from './unique-name';

/** Suggested name for a new folder: `new-folder`, uniquified. */
export function suggestFolderName(siblings?: SiblingEntry[] | undefined): string {
  const taken = (Array.isArray(siblings) ? siblings : [])
    .map((sibling) => sibling?.name)
    .filter(Boolean) as string[];
  return uniqueName('new-folder', taken);
}
