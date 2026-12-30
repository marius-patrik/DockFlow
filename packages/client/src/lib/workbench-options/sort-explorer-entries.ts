import { compareLocaleText } from '../locale-text/compare-locale-text';

export interface ExplorerEntryLike {
  name: string;
  type: 'file' | 'directory';
  modifiedAt: string;
}

export type ExplorerSortOrder =
  'default' | 'filesFirst' | 'type' | 'modified' | 'foldersNestsFiles';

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
