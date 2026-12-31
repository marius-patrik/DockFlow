import {
  columnIndex,
  type SheetComment,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';

const refOrder = (ref: string) => {
  const match = /^([A-Z]+)(\d+)$/.exec(ref.toUpperCase());
  return match ? Number(match[2]) * 16384 + columnIndex(match[1] ?? '') : 0;
};

/** Comments in reading order: sheet order, then row-major ref. */
export function sortedComments(workbook: SheetWorkbook): SheetComment[] {
  const order = new Map(workbook.sheetOrder.map((id, i) => [id, i]));
  return workbook.comments
    .map((comment, index) => ({ comment, index }))
    .sort(
      (a, b) =>
        (order.get(a.comment.sheetId) ?? workbook.sheetOrder.length) -
          (order.get(b.comment.sheetId) ?? workbook.sheetOrder.length) ||
        refOrder(a.comment.ref) - refOrder(b.comment.ref) ||
        a.index - b.index,
    )
    .map(({ comment }) => comment);
}
