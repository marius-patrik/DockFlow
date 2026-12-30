<<<<<<<< HEAD:plugins/cad/functions/drawings/generate-drawing.ts
import type { CadDesign, CadDrawing, CadRecomputeResult } from '../../cad-types';
import { drawingBendRows } from '../drawing-bend-rows';
import { drawingBomRows } from '../drawing-bom-rows';
import { drawingHoleRows } from '../drawing-hole-rows';
import { findMaterial } from '../find-material';
import { drawingModelHash } from './drawing-model-hash';
import { drawingSheetSize } from './drawing-sheet-size';
import type { GeneratedDrawing } from './drawing-types';
import { meshTriangles } from './mesh-triangles';
import { renderAnnotation } from './render-annotation';
import { renderDimension } from './render-dimension';
import { renderSheetChrome } from './render-sheet-chrome';
import { renderTable } from './render-table';
import { renderView } from './render-view';
import { scaleLabel } from './scale-label';
import { validateDrawing } from './validate-drawing';
import type { ViewContext, ViewTransform } from './view-context';
========
/** Part 5 of 5 — split from ../drawings.ts; entry re-exports all parts. */
import type { CadDesign, CadDrawing, CadRecomputeResult } from '../cad-types';
import { drawingBendRows, drawingBomRows, drawingHoleRows } from '../drawing-tables';
import { findMaterial } from '../materials';
import type { GeneratedDrawing } from './part-01';
import { drawingModelHash, drawingSheetSize, meshTriangles, validateDrawing } from './part-01';
import type { ViewContext, ViewTransform } from './part-02';
import { renderView, scaleLabel } from './part-03';
import { renderAnnotation, renderDimension, renderSheetChrome, renderTable } from './part-04';
>>>>>>>> origin/agent/strangler-database:plugins/cad/functions/drawings/part-05.ts

export function generateDrawing(input: {
  design: CadDesign;
  drawing: CadDrawing;
  result: CadRecomputeResult;
  designName?: string | undefined;
}): GeneratedDrawing {
  const { design, drawing, result } = input;
  const warnings = validateDrawing(drawing);
  const modelHash = drawingModelHash(design);
  const material = findMaterial(design, design.bodyMaterialId);
  const config = design.configurations?.find((c) => c.id === design.activeConfigurationId);
  const properties: Record<string, string> = {
    name: input.designName ?? drawing.name,
    title: input.designName ?? drawing.name,
    partNumber: config?.partNumber ?? drawing.properties?.partNumber ?? '—',
    material: material?.name ?? '—',
    mass: material ? `${((result.mass.volume / 1000) * material.density).toFixed(1)} g` : '—',
    volume: `${result.mass.volume.toFixed(1)} mm³`,
    scale: drawing.views[0] ? scaleLabel(drawing.views[0].scale) : '1:1',
    standard: drawing.standard,
    date: new Date().toISOString().slice(0, 10),
    revision: drawing.revisions?.[drawing.revisions.length - 1]?.rev ?? 'A',
    ...(drawing.properties ?? {}),
  };
  const triangles = meshTriangles(result);
  const bom = drawingBomRows(design, result, drawing);
  const holes = drawingHoleRows(design);
  const bends = drawingBendRows(design);
  const context: ViewContext = { design, drawing, result, triangles, warnings, properties };
  const transforms = new Map<string, ViewTransform>();
  const viewStats: GeneratedDrawing['viewStats'] = [];

  const sheets = drawing.sheets.map((sheet) => {
    const size = drawingSheetSize(sheet);
    const primitives = renderSheetChrome(sheet, drawing, properties);
    for (const view of drawing.views.filter((v) => v.sheetId === sheet.id)) {
      const rendered = renderView(view, context);
      transforms.set(view.id, rendered.transform);
      viewStats.push({
        viewId: view.id,
        visibleEdges: rendered.visible,
        hiddenEdges: rendered.hidden,
      });
      primitives.push(...rendered.primitives);
    }
    for (const dimension of drawing.dimensions) {
      const view = drawing.views.find((v) => v.id === dimension.viewId);
      if (!view || view.sheetId !== sheet.id) continue;
      const transform = transforms.get(view.id);
      if (transform) primitives.push(...renderDimension(dimension, transform, design));
    }
    for (const annotation of drawing.annotations) {
      const view = annotation.viewId
        ? drawing.views.find((v) => v.id === annotation.viewId)
        : undefined;
      if (view && view.sheetId !== sheet.id) continue;
      if (!view && sheet.id !== drawing.sheets[0]?.id) continue;
      primitives.push(
        ...renderAnnotation(
          annotation,
          view ? (transforms.get(view.id) ?? null) : null,
          properties,
        ),
      );
    }
    if (sheet.id === drawing.sheets[0]?.id) {
      if (drawing.tables?.bom?.enabled) {
        primitives.push(
          ...renderTable(
            drawing.tables.bom.position,
            'PARTS LIST',
            ['ITEM', 'PART NUMBER', 'DESCRIPTION', 'MATERIAL', 'QTY', 'MASS'],
            bom.map((row) => [
              String(row.item),
              row.partNumber,
              `${'  '.repeat(row.level)}${row.description}`,
              row.material,
              String(row.quantity),
              row.massGrams === null ? '—' : `${row.massGrams.toFixed(1)} g`,
            ]),
            [14, 34, 52, 36, 14, 24],
          ),
        );
      }
      if (drawing.tables?.holeTable?.enabled && holes.length > 0) {
        primitives.push(
          ...renderTable(
            drawing.tables.holeTable.position,
            'HOLE TABLE',
            ['TAG', 'X', 'Y', '⌀', 'DEPTH', 'TYPE'],
            holes.map((hole) => [
              hole.tag,
              hole.xMm.toFixed(2),
              hole.yMm.toFixed(2),
              hole.diameterMm.toFixed(2),
              hole.depthMm === 'through' ? 'THRU' : hole.depthMm.toFixed(2),
              hole.type,
            ]),
            [14, 22, 22, 18, 22, 30],
          ),
        );
      }
      if (drawing.tables?.bendTable?.enabled && bends.length > 0) {
        primitives.push(
          ...renderTable(
            drawing.tables.bendTable.position,
            'BEND TABLE',
            ['BEND', 'EDGE', 'ANGLE', 'RADIUS', 'ALLOWANCE', 'DIR'],
            bends.map((bend) => [
              String(bend.bend),
              bend.edge,
              `${bend.angleDeg.toFixed(0)}°`,
              bend.radiusMm.toFixed(2),
              bend.allowanceMm.toFixed(2),
              bend.direction,
            ]),
            [16, 24, 22, 24, 30, 18],
          ),
        );
      }
    }
    return {
      sheetId: sheet.id,
      name: sheet.name,
      widthMm: size.widthMm,
      heightMm: size.heightMm,
      primitives,
    };
  });

  return {
    drawingId: drawing.id,
    name: drawing.name,
    standard: drawing.standard,
    modelHash,
    outOfDate: drawing.generatedHash !== undefined && drawing.generatedHash !== modelHash,
    sheets,
    bom,
    holes,
    bends,
    warnings,
    viewStats,
  };
}
