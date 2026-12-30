import type { SheetCell } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Excel ordering rank: numbers < text < logicals < errors. */
function rank(cell: SheetCell | undefined): number {
  const v = cell?.v;
  if (typeof v === 'number') return 0;
  if (typeof v === 'string') return v.startsWith('#') && v.endsWith('!') ? 3 : 1;
  if (typeof v === 'boolean') return 2;
  return 4;
}

export function compareCells(
  a: SheetCell | undefined,
  b: SheetCell | undefined,
  caseSensitive = false,
): number {
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  const va = a?.v;
  const vb = b?.v;
  if (typeof va === 'number' && typeof vb === 'number') return va - vb;
  if (typeof va === 'boolean' && typeof vb === 'boolean') return Number(va) - Number(vb);
  const sa = String(va ?? '');
  const sb = String(vb ?? '');
  return caseSensitive
    ? sa < sb
      ? -1
      : sa > sb
        ? 1
        : 0
    : sa.localeCompare(sb, undefined, { sensitivity: 'base' });
}
