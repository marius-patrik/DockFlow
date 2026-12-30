/**
 * `explorer.sortOrder` ordering for Explorer entries. Pure: returns a
 * new array, never mutates the server listing. Name comparison is
 * locale-aware and numeric (`file2` before `file10`), matching VS
 * Code's default. `foldersNestsFiles` behaves like `default` here —
 * Dockflow's tree has no file nesting yet, so folders still sort
 * first; the value is accepted so profiles can carry it.
 */
import { compareLocaleText } from '@dockflow/lib/locale-text/compare-locale-text';

export interface ExplorerEntryLike {
  name: string;
  type: 'file' | 'directory';
  modifiedAt: string;
}

export type ExplorerSortOrder =
  'default' | 'filesFirst' | 'type' | 'modified' | 'foldersNestsFiles';

export function resolveExplorerSortOrder(value: unknown): ExplorerSortOrder {
  return value === 'filesFirst' ||
    value === 'type' ||
    value === 'modified' ||
    value === 'foldersNestsFiles'
    ? value
    : 'default';
}

function byName(a: ExplorerEntryLike, b: ExplorerEntryLike, locale: string): number {
  return compareLocaleText(a.name, b.name, locale);
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function sortExplorerEntries<T extends ExplorerEntryLike>(
  entries: readonly T[],
  order: ExplorerSortOrder,
  locale = 'en',
): T[] {
  const sorted = [...entries];
  switch (order) {
    case 'filesFirst':
      sorted.sort(
        (a, b) => Number(b.type === 'file') - Number(a.type === 'file') || byName(a, b, locale),
      );
      break;
    case 'type':
      sorted.sort(
        (a, b) =>
          Number(b.type === 'directory') - Number(a.type === 'directory') ||
          compareLocaleText(extensionOf(a.name), extensionOf(b.name), locale) ||
          byName(a, b, locale),
      );
      break;
    case 'modified':
      sorted.sort(
        (a, b) =>
          Date.parse(b.modifiedAt || '') - Date.parse(a.modifiedAt || '') || byName(a, b, locale),
      );
      break;
    default:
      sorted.sort(
        (a, b) =>
          Number(b.type === 'directory') - Number(a.type === 'directory') || byName(a, b, locale),
      );
  }
  return sorted;
}
