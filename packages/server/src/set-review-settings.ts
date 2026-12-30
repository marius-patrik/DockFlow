import { omitUndefined, type PartialUndefined } from '@dockflow/client/lib/omit-undefined';
import type { SheetReviewSettings, SheetWorkbook } from '@dockflow/client/lib/sheet-model';

export function setReviewSettings(
  workbook: SheetWorkbook,
  input: PartialUndefined<SheetReviewSettings>,
) {
  workbook.review = { ...workbook.review, ...omitUndefined(input) };
  return { workbook, review: workbook.review };
}
