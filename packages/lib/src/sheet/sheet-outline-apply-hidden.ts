import { outlineGroups } from '@dockflow/lib/sheet/outline-groups';
import type { SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import { levelAt } from '@dockflow/lib/sheet/sheet-outline-level-at';

/** Re-derive hidden flags for grouped rows/columns from collapse state. */
export function applyHidden(sheet: SheetWorksheet): void {
  for (const axis of ['rows', 'columns'] as const) {
    const data = axis === 'rows' ? sheet.rowData : sheet.columnData;
    const hidden = new Set<number>();
    for (const group of outlineGroups(sheet, axis)) {
      if (!group.collapsed) continue;
      for (let i = group.detailStart; i <= group.detailEnd; i++) {
        if (levelAt(sheet, axis, i) >= group.level) hidden.add(i);
      }
    }
    for (const [key, entry] of Object.entries(data)) {
      const index = Number(key);
      if (levelAt(sheet, axis, index) === 0) continue;
      if (hidden.has(index)) entry.hd = 1;
      else delete entry.hd;
    }
    for (const index of hidden) {
      data[String(index)] ??= {};
      (data[String(index)] as { hd?: number }).hd = 1;
    }
  }
}
