import { drawingToPdf } from '@dockflow/plugin-cad/functions/drawing-to-pdf';
import { generateDrawing } from '@dockflow/plugin-cad/functions/drawings';
import type { CadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import { findDrawing } from './find-drawing';
import { recomputeForDrawing } from './recompute-for-drawing';

/** Drawing PDF for the export router (§1/§14): generate + render. */
export async function drawingPdfForExport(
  userId: string,
  document: CadDesign,
  designName: string | undefined,
): Promise<{ filename: string; base64: string }> {
  const drawing = findDrawing(document, undefined, undefined);
  const { result } = await recomputeForDrawing(userId, document);
  const generated = generateDrawing({ design: document, drawing, result, designName });
  return {
    filename: `${drawing.name}.pdf`,
    base64: Buffer.from(drawingToPdf(generated)).toString('base64'),
  };
}
