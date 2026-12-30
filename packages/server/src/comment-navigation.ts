import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sortedComments } from './sorted-comments';

/** Previous/next comment navigation, wrapping (Excel Review > Previous/Next). */
export function commentNavigation(
  workbook: SheetWorkbook,
  input: { currentId?: string | undefined; direction: 'previous' | 'next' },
) {
  const sorted = sortedComments(workbook);
  if (sorted.length === 0) return { comment: null, index: -1, total: 0 };
  const current = sorted.findIndex((c) => c.id === input.currentId);
  const step = input.direction === 'next' ? 1 : -1;
  const index =
    current === -1
      ? step === 1
        ? 0
        : sorted.length - 1
      : (current + step + sorted.length) % sorted.length;
  return { comment: sorted[index], index, total: sorted.length };
}
