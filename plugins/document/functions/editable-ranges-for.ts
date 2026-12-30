import { rangeAppliesTo } from './range-applies-to';
import type { EditableRange, RestrictEditingSettings } from './restrict-editing';

/** Ranges the given author (with group memberships) may edit. */
export function editableRangesFor(
  settings: RestrictEditingSettings,
  author?: string,
  groups: readonly string[] = [],
): EditableRange[] {
  if (author && settings.blockedAuthors.includes(author)) return [];
  return settings.editableRanges.filter(
    (range) => range.from <= range.to && rangeAppliesTo(range, author, groups),
  );
}
