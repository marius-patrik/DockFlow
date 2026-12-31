import type { PageSetup } from '@dockflow/lib/document-types';
import { printRenderManifest } from './print-render-manifest';
import type { PreviewPage, PrintJobPlan, PrintSide } from './printing';

export function previewModel(plan: PrintJobPlan, zoomPercent = 100, pageSetup?: PageSetup) {
  const manifest = printRenderManifest(plan, pageSetup);
  const zoom = Math.min(400, Math.max(10, zoomPercent)) / 100;
  const pxPerCm = 37.8; // CSS px per cm at 96dpi
  const pages: PreviewPage[] = [];
  plan.sheets.forEach((sheet, index) => {
    const sides: Array<['front' | 'back', PrintSide | null]> = [
      ['front', sheet.front],
      ['back', sheet.back],
    ];
    for (const [side, value] of sides) {
      if (!value) continue;
      pages.push({
        sheet: index + 1,
        side,
        placements: value.placements,
        widthPx: Math.round(manifest.pageWidthCm * pxPerCm * zoom),
        heightPx: Math.round(manifest.pageHeightCm * pxPerCm * zoom),
        rulerTicksCm: Array.from(
          { length: Math.floor(manifest.pageWidthCm) + 1 },
          (_, tick) => tick,
        ),
      });
    }
  });
  return { pages, marginCm: manifest.marginCm, zoomPercent: Math.round(zoom * 100) };
}
