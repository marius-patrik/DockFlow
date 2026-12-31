import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import type {
  SheetReviewSettings,
  SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';

export function setReviewSettings(
  workbook: SheetWorkbook,
  input: PartialUndefined<SheetReviewSettings>,
) {
  workbook.review = { ...workbook.review, ...omitUndefined(input) };
  return { workbook, review: workbook.review };
}
