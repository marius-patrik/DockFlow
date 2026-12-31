import { BROWSING_COLUMNS, type BrowsingColumn } from './music-browsing-depth';

export function parseVisibleColumns(value: unknown): BrowsingColumn[] {
  const wanted = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const seen = new Set<BrowsingColumn>(['title']);
  for (const entry of wanted) {
    const column = String(entry).trim() as BrowsingColumn;
    if ((BROWSING_COLUMNS as readonly string[]).includes(column)) seen.add(column);
  }
  return BROWSING_COLUMNS.filter((column) => seen.has(column));
}
