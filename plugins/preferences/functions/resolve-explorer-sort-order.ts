import type { ExplorerSortOrder } from './sort-explorer-entries';

export function resolveExplorerSortOrder(value: unknown): ExplorerSortOrder {
  return value === 'filesFirst' ||
    value === 'type' ||
    value === 'modified' ||
    value === 'foldersNestsFiles'
    ? value
    : 'default';
}
