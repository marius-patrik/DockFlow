import type { SortKey, TableCellModel } from './tables';
import { cloneGrid } from './tables-clone-grid';

/** Multi-key sort; the header row stays put when `hasHeader`. */
export function sortTable(
  grid: TableCellModel[][],
  keys: SortKey[],
  hasHeader = true,
): TableCellModel[][] {
  const next = cloneGrid(grid);
  const head = hasHeader && next.length > 1 ? next.slice(0, 1) : [];
  const body = next.slice(head.length);
  const value = (cell: TableCellModel | undefined, type: SortKey['type']): number | string => {
    const text = cell?.text ?? '';
    if (type === 'number') return Number.parseFloat(text.replace(/[^0-9.-]/g, '')) || 0;
    if (type === 'date') return Date.parse(text) || 0;
    return text.toLocaleLowerCase();
  };
  body.sort((a, b) => {
    for (const key of keys.slice(0, 3)) {
      const va = value(a[key.column], key.type);
      const vb = value(b[key.column], key.type);
      const order = va < vb ? -1 : va > vb ? 1 : 0;
      if (order !== 0) return key.direction === 'descending' ? -order : order;
    }
    return 0;
  });
  return [...head, ...body];
}
