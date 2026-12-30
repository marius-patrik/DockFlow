import type { CadDrawing } from '../../cad-types';
import { drawingSheetSize } from './drawing-sheet-size';

export function validateDrawing(drawing: CadDrawing): string[] {
  const problems: string[] = [];
  const sheetIds = new Set<string>();
  for (const sheet of drawing.sheets) {
    if (sheetIds.has(sheet.id)) problems.push(`duplicate sheet id ${sheet.id}`);
    sheetIds.add(sheet.id);
    const size = drawingSheetSize(sheet);
    if (!(size.widthMm > 0) || !(size.heightMm > 0)) problems.push(`sheet ${sheet.id} has no size`);
  }
  const viewIds = new Set<string>();
  for (const view of drawing.views) {
    if (viewIds.has(view.id)) problems.push(`duplicate view id ${view.id}`);
    viewIds.add(view.id);
    if (!sheetIds.has(view.sheetId))
      problems.push(`view ${view.id} references unknown sheet ${view.sheetId}`);
    if (!(view.scale > 0)) problems.push(`view ${view.id} scale must be positive`);
    if (
      view.kind === 'projected' &&
      view.parentViewId &&
      !drawing.views.some((v) => v.id === view.parentViewId)
    )
      problems.push(`view ${view.id} references unknown parent ${view.parentViewId}`);
    if ((view.kind === 'section' || view.kind === 'broken-out-section') && !view.section)
      problems.push(`section view ${view.id} has no section definition`);
    if (view.kind === 'detail' && !view.detail)
      problems.push(`detail view ${view.id} has no boundary`);
    if (view.kind === 'break' && view.break && view.break.toMm <= view.break.fromMm)
      problems.push(`break view ${view.id} interval is empty`);
  }
  for (const dimension of drawing.dimensions) {
    if (!viewIds.has(dimension.viewId))
      problems.push(`dimension ${dimension.id} references unknown view ${dimension.viewId}`);
    if (dimension.points.length < 2 && !dimension.holeFeatureId)
      problems.push(`dimension ${dimension.id} needs two anchor points or a hole feature`);
  }
  return problems;
}
