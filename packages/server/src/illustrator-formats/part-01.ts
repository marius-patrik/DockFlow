import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { evaluateDocument } from '@dockflow/plugin-vector/functions/illustrator/evaluate/evaluate-document';
import { flattenerDecision } from '@dockflow/plugin-vector/functions/illustrator/flattener-decision';
import {
  nodeSubpaths,
  normalizeDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import type { VectorDocument } from '@dockflow/plugin-vector/functions/illustrator/model/model-entities';
import { normalizePrintSettings } from '@dockflow/plugin-vector/functions/illustrator/normalize-print-settings';
import { paintBaseColor } from '@dockflow/plugin-vector/functions/illustrator/paint-base-color';
import { addPdfLinkAnnotations } from '@dockflow/plugin-vector/functions/illustrator/pdf-links';
import {
  buildXmp,
  type defaultPrintSettings,
  planPrintPages,
} from '@dockflow/plugin-vector/functions/illustrator/prepress';
import { printerMarks } from '@dockflow/plugin-vector/functions/illustrator/prepress/printer-marks';
import {
  cmykForVectorExport,
  type VectorBlackExport,
} from '@dockflow/plugin-vector/functions/illustrator/resolve-vector-black-export';
import {
  appendBezierCurve,
  closePath,
  cmyk,
  decodePDFRawStream,
  LineCapStyle,
  LineJoinStyle,
  lineTo,
  moveTo,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  PDFRawStream,
  PDFString,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  StandardFonts,
  setDashPattern,
  setFillingCmykColor,
  setFillingRgbColor,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingCmykColor,
  setStrokingRgbColor,
} from 'pdf-lib';
import { z } from 'zod';
import { jsonObjectWithinBytes } from '../json-object-within-bytes';
import { rgb01 } from './rgb01';

export const documentInput = jsonObjectWithinBytes(4 * 1024 * 1024);

export const marksInput = z
  .object({
    trim: z.boolean().default(true),
    registration: z.boolean().default(false),
    colorBars: z.boolean().default(false),
    pageInfo: z.boolean().default(false),
  })
  .default({ trim: true, registration: false, colorBars: false, pageInfo: false });

export const PDF_PRESETS = [
  'illustrator-default',
  'press-quality',
  'high-quality-print',
  'smallest-file',
  'pdfx-1a',
  'pdfx-3',
  'pdfx-4',
] as const;

export type PdfPreset = (typeof PDF_PRESETS)[number];

export const BLEND_PDF: Record<string, string> = {
  multiply: 'Multiply',
  screen: 'Screen',
  overlay: 'Overlay',
  darken: 'Darken',
  lighten: 'Lighten',
  'color-dodge': 'ColorDodge',
  'color-burn': 'ColorBurn',
  'hard-light': 'HardLight',
  'soft-light': 'SoftLight',
  difference: 'Difference',
  exclusion: 'Exclusion',
  hue: 'Hue',
  saturation: 'Saturation',
  color: 'Color',
  luminosity: 'Luminosity',
};

/** Render the document to PDF: one page per artboard (or the print plan
 * when settings are supplied), trim/bleed boxes, printer's marks,
 * CMYK for press/PDF/X presets, overprint + transparency ExtGStates,
 * XMP metadata and a PDF/X output intent. Print output uses this same
 * renderer, so print and PDF export match by construction (§21). */
async function _renderPdf(
  doc: VectorDocument,
  options: {
    preset?: PdfPreset | undefined;
    marks?:
      | { trim: boolean; registration: boolean; colorBars: boolean; pageInfo: boolean }
      | undefined;
    markOffset?: number | undefined;
    printSettings?: ReturnType<typeof defaultPrintSettings> | undefined;
    embedPrivateData?: boolean | undefined;
    /** Appearance of Black export preference; stock accurate. */
    blackExport?: VectorBlackExport | undefined;
  } = {},
): Promise<{ bytes: Uint8Array; pages: number; notes: string[] }> {
  const preset = options.preset ?? 'illustrator-default';
  const notes: string[] = [];
  const press = ['press-quality', 'pdfx-1a', 'pdfx-3', 'pdfx-4'].includes(preset);
  const useCmyk = doc.colorMode === 'cmyk' || press;
  const printSettings = options.printSettings
    ? normalizePrintSettings(options.printSettings)
    : undefined;
  const flattener = printSettings
    ? flattenerDecision(doc, printSettings, { pdfx1a: preset === 'pdfx-1a' })
    : null;
  const flatten = preset === 'pdfx-1a' || flattener?.flatten === true;
  if (preset === 'pdfx-1a')
    notes.push('PDF/X-1a: live transparency flattened (alpha baked to opaque)');
  if (flattener) notes.push(flattener.report);
  if (printSettings?.overprintBlack && printSettings.overprint !== 'discard')
    notes.push('Overprint black: black fills/strokes/text carry the overprint state');
  if (printSettings?.convertSpotToProcess) notes.push('Spot colours converted to process CMYK');
  if (options.blackExport === 'rich' && useCmyk)
    notes.push('Appearance of Black: pure black exported as rich black 60/40/40/100');
  if (printSettings?.emulsion === 'down')
    notes.push('Emulsion down: separations plates mirrored (report in print summary)');
  if (printSettings?.polarity === 'negative')
    notes.push('Negative polarity: separations plates inverted (report in print summary)');
  if (printSettings && printSettings.output === 'separations')
    notes.push(
      `Screening ${printSettings.screening.mode} ${printSettings.screening.frequencyLpi} lpi / ${printSettings.screening.resolutionDpi} dpi ${printSettings.screening.spotFunction} spot; printer ${printSettings.printerResolutionDpi} dpi (RIP applies the per-plate table)`,
    );
  if (preset.startsWith('pdfx'))
    notes.push(`${preset.toUpperCase()}: output intent FOGRA39 declared`);
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const settings = printSettings;
  const pages = settings
    ? planPrintPages(doc, settings)
    : doc.artboards.map((board, index) => ({
        artboardIndex: index,
        artboardName: board.name,
        source: { x: board.x, y: board.y, width: board.width, height: board.height },
        mediaWidth: board.width + doc.bleed.left + doc.bleed.right,
        mediaHeight: board.height + doc.bleed.top + doc.bleed.bottom,
        scale: 1,
        placement: { x: 0, y: 0 },
      }));
  const evaluated = evaluateDocument(doc, { forPrint: true });
  for (const plan of pages) {
    const markSpace =
      options.marks && (options.marks.trim || options.marks.registration || options.marks.colorBars)
        ? 72
        : 0;
    const pageWidth = settings ? plan.mediaWidth : plan.mediaWidth + markSpace * 2;
    const pageHeight = settings ? plan.mediaHeight : plan.mediaHeight + markSpace * 2;
    const page = pdf.addPage([pageWidth, pageHeight]);
    const trimX = settings ? plan.placement.x : markSpace + doc.bleed.left;
    const trimY = settings ? plan.placement.y : markSpace + doc.bleed.bottom;
    const trimW = plan.source.width * plan.scale;
    const trimH = plan.source.height * plan.scale;
    page.setTrimBox(trimX, trimY, trimW, trimH);
    page.setBleedBox(
      Math.max(0, trimX - doc.bleed.left),
      Math.max(0, trimY - doc.bleed.bottom),
      trimW + doc.bleed.left + doc.bleed.right,
      trimH + doc.bleed.top + doc.bleed.bottom,
    );
    const px = (x: number) => trimX + (x - plan.source.x) * plan.scale;
    const py = (y: number) => trimY + trimH - (y - plan.source.y) * plan.scale;
    let gsCounter = 0;
    const applyState = (alpha: number, blendMode?: string | undefined, overprint?: boolean) => {
      const dict = pdf.context.flateStream('', {}).dict;
      dict.set(PDFName.of('Type'), PDFName.of('ExtGState'));
      if (!flatten && alpha < 1) {
        dict.set(PDFName.of('ca'), PDFNumber.of(alpha));
        dict.set(PDFName.of('CA'), PDFNumber.of(alpha));
      }
      const blend = blendMode ? BLEND_PDF[blendMode] : undefined;
      if (blend && !flatten) dict.set(PDFName.of('BM'), PDFName.of(blend));
      if (overprint && settings?.overprint !== 'discard') {
        dict.set(PDFName.of('OP'), pdf.context.obj(true));
        dict.set(PDFName.of('op'), pdf.context.obj(true));
        dict.set(PDFName.of('OPM'), PDFNumber.of(1));
      }
      gsCounter += 1;
      const name = PDFName.of(`GS${gsCounter}`);
      page.node.setExtGState(name, dict);
      page.pushOperators(
        pushGraphicsState(),
        PDFOperator.of(PDFOperatorNames.SetGraphicsStateParams, [name]),
      );
    };
    const isBlackPaint = (color: string) => {
      const [r, g, b] = rgb01(color);
      return r <= 0.1 && g <= 0.1 && b <= 0.1;
    };
    const overprintFor = (color: string, itemOverprint?: boolean) =>
      itemOverprint === true || (settings?.overprintBlack === true && isBlackPaint(color));
    for (const entry of evaluated) {
      const node = entry.node;
      if (!node.visible) continue;
      if (node.kind === 'text') {
        const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
        const color = fill ? paintBaseColor(fill.paint, doc.swatches) : null;
        const [r, g, b] = rgb01(color ?? '#000000');
        const cmykValue = cmykForVectorExport(
          color ?? '#000000',
          options.blackExport ?? 'accurate',
        );
        const textOverprint = overprintFor(color ?? '#000000', fill?.overprint);
        if (textOverprint) applyState(node.appearance.opacity, undefined, true);
        page.drawText(node.text, {
          x: px(node.x),
          y: py(node.y),
          size: node.fontSize * plan.scale,
          font,
          color: useCmyk
            ? cmyk(cmykValue.c / 100, cmykValue.m / 100, cmykValue.y / 100, cmykValue.k / 100)
            : rgb(r, g, b),
          opacity: flatten ? 1 : node.appearance.opacity,
        });
        if (textOverprint) page.pushOperators(popGraphicsState());
        continue;
      }
      for (const item of [...node.appearance.items].reverse()) {
        if (!item.visible || item.paint.type === 'none') continue;
        const color = paintBaseColor(item.paint, doc.swatches);
        if (!color) continue;
        const alpha = item.opacity * node.appearance.opacity;
        applyState(
          alpha,
          item.blendMode !== 'normal' ? item.blendMode : node.appearance.blendMode,
          overprintFor(color, item.overprint),
        );
        const [r, g, b] = rgb01(color);
        const cmykValue = cmykForVectorExport(color, options.blackExport ?? 'accurate');
        const operators: PDFOperator[] = [];
        if (item.kind === 'fill') {
          operators.push(
            useCmyk
              ? setFillingCmykColor(
                  cmykValue.c / 100,
                  cmykValue.m / 100,
                  cmykValue.y / 100,
                  cmykValue.k / 100,
                )
              : setFillingRgbColor(r, g, b),
          );
        } else if (item.stroke) {
          operators.push(
            useCmyk
              ? setStrokingCmykColor(
                  cmykValue.c / 100,
                  cmykValue.m / 100,
                  cmykValue.y / 100,
                  cmykValue.k / 100,
                )
              : setStrokingRgbColor(r, g, b),
            setLineWidth(item.stroke.weight * plan.scale),
            setLineCap(
              item.stroke.cap === 'round'
                ? LineCapStyle.Round
                : item.stroke.cap === 'projecting'
                  ? LineCapStyle.Projecting
                  : LineCapStyle.Butt,
            ),
            setLineJoin(
              item.stroke.join === 'round'
                ? LineJoinStyle.Round
                : item.stroke.join === 'bevel'
                  ? LineJoinStyle.Bevel
                  : LineJoinStyle.Miter,
            ),
            setDashPattern(
              item.stroke.dash.map((d) => d * plan.scale),
              item.stroke.dashOffset * plan.scale,
            ),
          );
        }
        for (const sp of nodeSubpaths(node)) {
          const anchors = sp.anchors;
          if (!anchors.length) continue;
          operators.push(moveTo(px(anchors[0]!.point.x), py(anchors[0]!.point.y)));
          const count = sp.closed ? anchors.length : anchors.length - 1;
          for (let i = 0; i < count; i++) {
            const from = anchors[i]!;
            const to = anchors[(i + 1) % anchors.length]!;
            if (from.outHandle || to.inHandle) {
              const c1 = from.outHandle ?? from.point;
              const c2 = to.inHandle ?? to.point;
              operators.push(
                appendBezierCurve(
                  px(c1.x),
                  py(c1.y),
                  px(c2.x),
                  py(c2.y),
                  px(to.point.x),
                  py(to.point.y),
                ),
              );
            } else {
              operators.push(lineTo(px(to.point.x), py(to.point.y)));
            }
          }
          if (sp.closed) operators.push(closePath());
        }
        page.pushOperators(...operators);
        page.pushOperators(
          PDFOperator.of(
            item.kind === 'fill'
              ? node.kind === 'path' && node.fillRule === 'evenodd'
                ? PDFOperatorNames.FillEvenOdd
                : PDFOperatorNames.FillNonZero
              : PDFOperatorNames.StrokePath,
          ),
        );
        page.pushOperators(popGraphicsState());
      }
    }
    if (options.marks) {
      const marks = printerMarks(
        { width: trimW, height: trimH },
        { marks: options.marks, markOffset: options.markOffset ?? 18 },
        `${doc.name} · ${plan.artboardName} · ${new Date().toISOString().slice(0, 10)}`,
      );
      for (const mark of marks) {
        for (const seg of mark.segments) {
          page.drawLine({
            start: { x: trimX + seg.x1, y: trimY + trimH - seg.y1 },
            end: { x: trimX + seg.x2, y: trimY + trimH - seg.y2 },
            thickness: 0.25,
            color: rgb(0, 0, 0),
          });
        }
        for (const circle of mark.circles) {
          page.drawCircle({
            x: trimX + circle.x,
            y: trimY + trimH - circle.y,
            size: circle.r,
            borderWidth: 0.25,
            borderColor: rgb(0, 0, 0),
          });
        }
        for (const swatch of mark.swatches) {
          const [r, g, b] = rgb01(swatch.color);
          page.drawRectangle({
            x: trimX + swatch.x,
            y: trimY + trimH - swatch.y - swatch.size,
            width: swatch.size,
            height: swatch.size,
            color: rgb(r, g, b),
          });
        }
        if (mark.text)
          page.drawText(mark.text.value, {
            x: trimX + mark.text.x,
            y: trimY + trimH - mark.text.y,
            size: 8,
            font,
            color: rgb(0, 0, 0),
          });
      }
    }
    const linkCount = addPdfLinkAnnotations(pdf, page, doc, plan.source, px, py, plan.scale);
    if (linkCount > 0 && !notes.some((n) => n.startsWith('PDF link annotations')))
      notes.push(`PDF link annotations: ${linkCount} hyperlink(s) on page ${plan.artboardName}`);
  }
  pdf.setTitle(doc.metadata.title || doc.name);
  pdf.setAuthor(doc.metadata.author);
  pdf.setSubject(doc.metadata.description);
  pdf.setKeywords(doc.metadata.keywords);
  pdf.setProducer('Dockflow Vector');
  pdf.setCreator('Dockflow');
  // XMP metadata stream (§26 round-trip).
  const xmpStream = pdf.context.flateStream(buildXmp(doc), {
    Type: 'Metadata',
    Subtype: 'XML',
  });
  pdf.catalog.set(PDFName.of('Metadata'), pdf.context.register(xmpStream));
  if (preset.startsWith('pdfx')) {
    const intent = pdf.context.obj({
      Type: 'OutputIntent',
      S: 'GTS_PDFX',
      OutputConditionIdentifier: PDFString.of('FOGRA39'),
      RegistryName: PDFString.of('http://www.color.org'),
      Info: PDFString.of('FOGRA39 (declared; ICC profile stream pending colour-management slice)'),
    });
    pdf.catalog.set(PDFName.of('OutputIntents'), pdf.context.obj([pdf.context.register(intent)]));
  }
  if (options.embedPrivateData) {
    // .ai strategy (§5.5 of the plan): PDF-compatible file carrying the
    // full Dockflow editing document as private data, so reopening in
    // Dockflow is lossless and other tools see standard PDF artwork.
    await pdf.attach(new TextEncoder().encode(JSON.stringify(doc)), 'dockflow-document.json', {
      mimeType: 'application/vnd.dockflow.vector+json',
      description: 'Dockflow private editing data (AIPrivateData equivalent)',
    });
    notes.push('Private editing data embedded (dockflow-document.json attachment)');
  }
  const bytes = await pdf.save({ useObjectStreams: preset === 'smallest-file' });
  return { bytes, pages: pages.length, notes };
}

/** Extract the Dockflow private editing document from an .ai/PDF, if any. */
async function _extractPrivateData(pdf: PDFDocument): Promise<VectorDocument | null> {
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const subtype = object.dict.get(PDFName.of('Subtype'))?.toString() ?? '';
    if (!subtype.includes('dockflow')) continue;
    try {
      const decoded = decodePDFRawStream(object).decode();
      return normalizeDocument(JSON.parse(new TextDecoder().decode(decoded)));
    } catch (error) {
      ignoreCaughtError(
        'extract private data in illustrator formats',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      return null;
    }
  }
  return null;
}
