import { buildTableBlock } from './build-table-block';
import { calendarRows } from './calendar-rows';
import type { QuickTableParams, TableBlock } from './insert-tables';
import { clampInt } from './insert-tables-clamp-int';

export function buildQuickTable(id: string, params: QuickTableParams = {}): TableBlock {
  const now = new Date();
  switch (id) {
    case 'calendar': {
      const year = clampInt(params.year, 1900, 2200, now.getFullYear());
      const month = clampInt(params.month, 1, 12, now.getMonth() + 1);
      return buildTableBlock(calendarRows(year, month, params.weekdayLabels), {
        headerRow: true,
        autoFit: 'window',
      });
    }
    case 'invoice':
      return buildTableBlock(
        [
          ['Item', 'Quantity', 'Unit price', 'Amount'],
          ['', '1', '', ''],
          ['', '1', '', ''],
          ['', '1', '', ''],
          ['', '', 'Subtotal', ''],
          ['', '', 'Tax', ''],
          ['', '', 'Total', ''],
        ],
        { headerRow: true, autoFit: 'window' },
      );
    case 'agenda':
      return buildTableBlock(
        [
          ['Time', 'Topic', 'Owner'],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
        ],
        { headerRow: true, autoFit: 'window' },
      );
    case 'comparison':
      return buildTableBlock(
        [
          ['', 'Option A', 'Option B'],
          ['Price', '', ''],
          ['Features', '', ''],
          ['Support', '', ''],
          ['Notes', '', ''],
        ],
        { headerRow: true, autoFit: 'window' },
      );
    default:
      return buildTableBlock(
        [
          ['Item', 'Description', 'Status'],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
          ['', '', ''],
        ],
        { headerRow: true, autoFit: 'window' },
      );
  }
}
