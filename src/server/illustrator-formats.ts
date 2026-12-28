import { gunzipSync, gzipSync } from 'node:zlib';
import JSZip from 'jszip';
import {
  appendBezierCurve,
  closePath,
  cmyk,
  decodePDFRawStream,
  LineCapStyle,
  LineJoinStyle,
  lineTo,
  moveTo,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  PDFRawStream,
  type PDFRef,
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
import sharp from 'sharp';
import { z } from 'zod';
import { paintBaseColor } from '../lib/illustrator/appearance';
import { hexToCmyk } from '../lib/illustrator/colour';
import { evaluateDocument } from '../lib/illustrator/evaluate';
import { exportDxf, exportEps, importDxf, importEps } from '../lib/illustrator/formats';
import {
  createDocument,
  fillItem,
  newId,
  nodeSubpaths,
  normalizeDocument,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '../lib/illustrator/model';
import { addPdfLinkAnnotations } from '../lib/illustrator/pdf-links';
import {
  buildXmp,
  convertColorMode,
  defaultPrintSettings,
  detectVectorFormat,
  documentStatistics,
  packageReport,
  parseXmp,
  planPrintPages,
  preflight,
  printerMarks,
  separations,
} from '../lib/illustrator/prepress';
import { flattenerDecision, normalizePrintSettings } from '../lib/illustrator/print-system';
import { exportSvg, importSvg } from '../lib/illustrator/svg';
import { omitUndefined } from '../lib/omit-undefined';
import { jsonObjectWithinBytes } from './bounded-json';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-7 procedures (parity §1/§21/§26): formats + prepress.
 * PDF/AI rendering server-side with pdf-lib (already in the stack; no new
 * dependency), EPS/DXF via the pure codecs, raster via sharp, package via
 * JSZip. Spread into the illustrator router; every procedure
 * auto-projects as an MCP tool (dockflow_illustrator_*).
 */
const documentInput = jsonObjectWithinBytes(4 * 1024 * 1024);
const marksInput = z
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

function rgb01(color: string): [number, number, number] {
  const match = color.match(/^#([0-9a-f]{6})$/i);
  if (!match) return [0, 0, 0];
  const value = Number.parseInt(match[1], 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

const BLEND_PDF: Record<string, string> = {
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
export async function renderPdf(
  doc: VectorDocument,
  options: {
    preset?: PdfPreset | undefined;
    marks?:
      | { trim: boolean; registration: boolean; colorBars: boolean; pageInfo: boolean }
      | undefined;
    markOffset?: number | undefined;
    printSettings?: ReturnType<typeof defaultPrintSettings> | undefined;
    embedPrivateData?: boolean | undefined;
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
        const cmykValue = hexToCmyk(color ?? '#000000');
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
        const cmykValue = hexToCmyk(color);
        const operators = [];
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
          operators.push(moveTo(px(anchors[0].point.x), py(anchors[0].point.y)));
          const count = sp.closed ? anchors.length : anchors.length - 1;
          for (let i = 0; i < count; i++) {
            const from = anchors[i];
            const to = anchors[(i + 1) % anchors.length];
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
async function extractPrivateData(pdf: PDFDocument): Promise<VectorDocument | null> {
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const subtype = object.dict.get(PDFName.of('Subtype'))?.toString() ?? '';
    if (!subtype.includes('dockflow')) continue;
    try {
      const decoded = decodePDFRawStream(object).decode();
      return normalizeDocument(JSON.parse(new TextDecoder().decode(decoded)));
    } catch {
      return null;
    }
  }
  return null;
}

/** PDF read (§26): content-stream artwork extraction (paths, colour,
 * text) for foreign PDFs; Dockflow .ai files reopen losslessly from
 * private data. Conversions are itemised in the report. */
export async function importPdf(
  bytes: Uint8Array,
  name: string,
): Promise<{
  document: VectorDocument;
  report: { format: string; objects: number; conversions: string[] };
}> {
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const privateDoc = await extractPrivateData(pdf);
  if (privateDoc) {
    return {
      document: privateDoc,
      report: {
        format: 'ai',
        objects: privateDoc.nodes.length,
        conversions: ['PDF-compatible AI reopened losslessly from Dockflow private editing data'],
      },
    };
  }
  const doc = createDocument(name);
  const conversions: string[] = [];
  const nodes: VectorNode[] = [];
  const page = pdf.getPage(0);
  const { width, height } = page.getSize();
  doc.artboards = [{ id: newId('artboard'), name: 'Artboard 1', x: 0, y: 0, width, height }];
  if (pdf.getPageCount() > 1)
    conversions.push(`Imported page 1 of ${pdf.getPageCount()} (multi-page placement pending)`);
  const contents = page.node.Contents();
  const streams: PDFRawStream[] = [];
  const collect = (value: unknown) => {
    const looked = pdf.context.lookup(value as PDFRef);
    if (looked instanceof PDFRawStream) streams.push(looked);
    else if (looked instanceof PDFArray) for (const entry of looked.asArray()) collect(entry);
  };
  if (contents) collect(contents);
  const content = streams
    .map((stream) => {
      try {
        return new TextDecoder('latin1').decode(decodePDFRawStream(stream).decode());
      } catch {
        return '';
      }
    })
    .join('\n');
  let fill = '#000000';
  let stroke = '#000000';
  let lineWidth = 1;
  let fontSize = 12;
  let textPos = { x: 0, y: 0 };
  let current: {
    closed: boolean;
    anchors: {
      point: { x: number; y: number };
      inHandle?: { x: number; y: number } | undefined;
      outHandle?: { x: number; y: number } | undefined;
      smooth?: boolean | undefined;
    }[];
  }[] = [];
  let open: (typeof current)[number] | null = null;
  const stack: number[] = [];
  const strings: string[] = [];
  const flush = (paint: 'fill' | 'stroke' | 'both') => {
    if (open) current.push(open);
    open = null;
    if (!current.length) return;
    const items = [];
    if (paint !== 'fill') items.push(strokeItem(solidPaint(stroke), lineWidth));
    if (paint !== 'stroke') items.push(fillItem(solidPaint(fill)));
    nodes.push({
      kind: 'path',
      id: newId('path'),
      name: `PDF path ${nodes.length + 1}`,
      subpaths: current,
      appearance: { items, opacity: 1 },
      visible: true,
      locked: false,
    });
    current = [];
  };
  const tokens =
    content.match(
      /\((?:\\.|[^()\\])*\)|<[0-9A-Fa-f\s]*>|\[[^\]]*\]|\/[A-Za-z0-9-]+|-?\d*\.?\d+|[A-Za-z'"*]{1,3}/g,
    ) ?? [];
  let unknown = 0;
  for (const token of tokens) {
    if (/^-?\d*\.?\d+$/.test(token)) {
      stack.push(Number(token));
      continue;
    }
    if (token.startsWith('(')) {
      strings.push(token.slice(1, -1).replace(/\\([()\\])/g, '$1'));
      continue;
    }
    if (token.startsWith('<')) {
      const hex = token.slice(1, -1).replace(/\s/g, '');
      let decoded = '';
      for (let h = 0; h + 1 < hex.length; h += 2)
        decoded += String.fromCharCode(Number.parseInt(hex.slice(h, h + 2), 16));
      if (decoded) strings.push(decoded);
      continue;
    }
    if (token.startsWith('/') || token.startsWith('[')) continue;
    const pop = (count: number) => stack.splice(Math.max(0, stack.length - count), count);
    const pt = (x: number, y: number) => ({ x, y: height - y });
    switch (token) {
      case 'm': {
        const [x, y] = pop(2);
        if (open) current.push(open);
        open = { closed: false, anchors: [{ point: pt(x, y) }] };
        break;
      }
      case 'l': {
        const [x, y] = pop(2);
        open?.anchors.push({ point: pt(x, y) });
        break;
      }
      case 'c': {
        const [x1, y1, x2, y2, x3, y3] = pop(6);
        if (open?.anchors.length) {
          open.anchors[open.anchors.length - 1].outHandle = pt(x1, y1);
          open.anchors.push({ point: pt(x3, y3), inHandle: pt(x2, y2), smooth: true });
        }
        break;
      }
      case 're': {
        const [x, y, w, h] = pop(4);
        if (open) current.push(open);
        const a = pt(x, y + h);
        open = {
          closed: true,
          anchors: [
            { point: a },
            { point: { x: a.x + w, y: a.y } },
            { point: { x: a.x + w, y: a.y + h } },
            { point: { x: a.x, y: a.y + h } },
          ],
        };
        break;
      }
      case 'h':
        if (open) open.closed = true;
        break;
      case 'f':
      case 'f*':
        flush('fill');
        break;
      case 'S':
      case 's':
        flush('stroke');
        break;
      case 'B':
      case 'B*':
      case 'b':
        flush('both');
        break;
      case 'rg': {
        const [r, g, b] = pop(3);
        fill = `#${[r, g, b]
          .map((v) =>
            Math.round(v * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
        break;
      }
      case 'RG': {
        const [r, g, b] = pop(3);
        stroke = `#${[r, g, b]
          .map((v) =>
            Math.round(v * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
        break;
      }
      case 'k': {
        const [c, m, y, k] = pop(4);
        const ch = (v: number) =>
          Math.round(255 * (1 - v) * (1 - k))
            .toString(16)
            .padStart(2, '0');
        fill = `#${ch(c)}${ch(m)}${ch(y)}`;
        doc.colorMode = 'cmyk';
        break;
      }
      case 'K': {
        const [c, m, y, k] = pop(4);
        const ch = (v: number) =>
          Math.round(255 * (1 - v) * (1 - k))
            .toString(16)
            .padStart(2, '0');
        stroke = `#${ch(c)}${ch(m)}${ch(y)}`;
        break;
      }
      case 'g':
      case 'G': {
        const [gray] = pop(1);
        const hex = Math.round(gray * 255)
          .toString(16)
          .padStart(2, '0');
        if (token === 'g') fill = `#${hex}${hex}${hex}`;
        else stroke = `#${hex}${hex}${hex}`;
        break;
      }
      case 'w':
        lineWidth = pop(1)[0] ?? 1;
        break;
      case 'Tf':
        fontSize = pop(1)[0] ?? fontSize;
        break;
      case 'Td':
      case 'TD': {
        const [x, y] = pop(2);
        textPos = { x: textPos.x + x, y: textPos.y + y };
        break;
      }
      case 'Tm': {
        const values = pop(6);
        textPos = { x: values[4] ?? 0, y: values[5] ?? 0 };
        break;
      }
      case 'TJ':
      case 'Tj':
      case "'":
      case '"': {
        const text = strings.pop() ?? '';
        if (text)
          nodes.push({
            kind: 'text',
            id: newId('text'),
            name: text.slice(0, 32),
            text,
            x: textPos.x,
            y: height - textPos.y,
            fontSize,
            appearance: { items: [fillItem(solidPaint(fill))], opacity: 1 },
            visible: true,
            locked: false,
          });
        break;
      }
      default:
        if (
          [
            'q',
            'Q',
            'BT',
            'ET',
            'cm',
            'gs',
            'J',
            'j',
            'M',
            'd',
            'ri',
            'i',
            'W',
            'W*',
            'n',
            'Tc',
            'Tw',
            'Tz',
            'TL',
            'Tr',
            'Ts',
            'sh',
            'Do',
            'MP',
            'DP',
            'BMC',
            'BDC',
            'EMC',
            'BX',
            'EX',
          ].includes(token)
        ) {
          stack.length = 0;
        } else {
          unknown += 1;
          stack.length = 0;
        }
    }
  }
  if (unknown) conversions.push(`${unknown} unsupported PDF operator(s) skipped`);
  conversions.push(
    'Foreign PDF: artwork extracted from content stream; fonts/shadings approximated',
  );
  doc.nodes = nodes;
  const xmpRef = pdf.catalog.get(PDFName.of('Metadata'));
  const xmpStream = xmpRef ? pdf.context.lookup(xmpRef as PDFRef) : null;
  if (xmpStream instanceof PDFRawStream) {
    try {
      const xmp = new TextDecoder().decode(decodePDFRawStream(xmpStream).decode());
      doc.metadata = { ...doc.metadata, ...parseXmp(xmp) };
      conversions.push('XMP metadata read into Document Info');
    } catch {
      // Metadata is best-effort; artwork import already succeeded.
    }
  }
  void PDFDict;
  return { document: doc, report: { format: 'pdf', objects: nodes.length, conversions } };
}

const printSettingsInput = z
  .object({
    copies: z.number().int().min(1).max(999).default(1),
    collate: z.boolean().default(true),
    reverseOrder: z.boolean().default(false),
    range: z.string().max(200).default('all'),
    ignoreArtboards: z.boolean().default(false),
    mediaWidth: z.number().min(50).max(10000).default(595),
    mediaHeight: z.number().min(50).max(10000).default(842),
    orientation: z.enum(['portrait', 'landscape']).default('portrait'),
    scaleMode: z.enum(['fit', 'custom', 'tile']).default('fit'),
    scalePercent: z.number().min(1).max(1000).default(100),
    tileOverlap: z.number().min(0).max(500).default(18),
    marks: marksInput,
    markOffset: z.number().min(0).max(200).default(18),
    useDocumentBleed: z.boolean().default(true),
    output: z.enum(['composite', 'separations']).default('composite'),
    convertSpotToProcess: z.boolean().default(false),
    overprint: z.enum(['preserve', 'discard', 'simulate']).default('preserve'),
    flattener: z.enum(['high', 'medium', 'low']).default('high'),
    placement: z
      .enum([
        'top-left',
        'top-center',
        'top-right',
        'middle-left',
        'center',
        'middle-right',
        'bottom-left',
        'bottom-center',
        'bottom-right',
      ])
      .default('center'),
    placementOffsetX: z.number().min(-5000).max(5000).default(0),
    placementOffsetY: z.number().min(-5000).max(5000).default(0),
    tileMode: z.enum(['imageable', 'full']).default('full'),
    imageableMargin: z.number().min(0).max(500).default(36),
    overprintBlack: z.boolean().default(false),
    screening: z
      .object({
        mode: z.enum(['host', 'in-rip']).default('in-rip'),
        resolutionDpi: z.number().min(72).max(9600).default(2400),
        frequencyLpi: z.number().min(10).max(600).default(150),
        angleOffset: z.number().min(-180).max(180).default(0),
        spotFunction: z
          .enum(['round', 'diamond', 'ellipse', 'line', 'square', 'cross'])
          .default('round'),
      })
      .prefault({}),
    emulsion: z.enum(['up', 'down']).default('up'),
    polarity: z.enum(['positive', 'negative']).default('positive'),
    printerResolutionDpi: z.number().min(72).max(9600).default(2400),
  })
  .prefault({});

export const illustratorFormatsProcedures = {
  /** Export PDF with a preset, marks/bleed, XMP (§26). */
  exportPdf: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        preset: z.enum(PDF_PRESETS).default('illustrator-default'),
        marks: marksInput.optional(),
        markOffset: z.number().min(0).max(200).default(18),
        preserveEditing: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const { bytes, pages, notes } = await renderPdf(doc, {
        preset: input.preset,
        marks: input.marks,
        markOffset: input.markOffset,
        embedPrivateData: input.preserveEditing,
      });
      return {
        filename: `${doc.name}.pdf`,
        base64: Buffer.from(bytes).toString('base64'),
        pages,
        preset: input.preset,
        notes,
      };
    }),
  /** Export .ai: PDF-compatible with private editing data (§26). */
  exportAi: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        pdfCompatible: z.boolean().default(true),
        template: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const { bytes, notes } = await renderPdf(doc, {
        preset: 'illustrator-default',
        embedPrivateData: true,
      });
      return {
        filename: `${doc.name}.${input.template ? 'ait' : 'ai'}`,
        base64: Buffer.from(bytes).toString('base64'),
        pdfCompatible: input.pdfCompatible,
        notes: [
          ...notes,
          input.pdfCompatible
            ? 'PDF-compatible content included (standard PDF artwork + private data)'
            : 'Private data only strategy still ships a PDF container for compatibility',
        ],
      };
    }),
  /** Open any supported format by content detection (§1/§26). */
  importFile: protectedProcedure
    .input(
      z.object({
        base64: z.string().max(64 * 1024 * 1024),
        filename: z.string().max(300).default('artwork'),
      }),
    )
    .mutation(async ({ input }) => {
      const bytes = Buffer.from(input.base64, 'base64');
      const detected = detectVectorFormat(bytes, input.filename);
      const name = input.filename.replace(/\.[^.]+$/, '') || 'Imported artwork';
      switch (detected.format) {
        case 'svg':
          return {
            document: importSvg(bytes.toString('utf8'), name),
            report: { format: 'svg', objects: 0, conversions: [detected.detail] },
          };
        case 'svgz': {
          const svg = gunzipSync(bytes).toString('utf8');
          return {
            document: importSvg(svg, name),
            report: {
              format: 'svgz',
              objects: 0,
              conversions: ['gzip decompressed, then SVG import'],
            },
          };
        }
        case 'eps':
          return importEps(bytes.toString('latin1'), name);
        case 'dxf':
          return importDxf(bytes.toString('utf8'), name);
        case 'ai':
        case 'pdf':
          return importPdf(bytes, name);
        default:
          return {
            document: createDocument(name),
            report: {
              format: detected.format,
              objects: 0,
              conversions: [
                `${detected.detail}: no vector importer for this format yet (DWG needs a licensed/approved decoder decision; raster files place as images in §15)`,
              ],
            },
          };
      }
    }),
  exportEps: protectedProcedure
    .input(z.object({ document: documentInput, marks: marksInput.optional() }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      return { filename: `${doc.name}.eps`, text: exportEps(doc, { marks: input.marks }) };
    }),
  exportDxf: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      return { filename: `${doc.name}.dxf`, text: exportDxf(doc) };
    }),
  exportSvgz: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      return {
        filename: `${doc.name}.svgz`,
        base64: gzipSync(Buffer.from(exportSvg(doc))).toString('base64'),
      };
    }),
  /** Raster export (§26): PNG/JPEG/TIFF/WebP/GIF at scale or DPI. */
  exportRaster: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        format: z.enum(['png', 'jpeg', 'tiff', 'webp', 'gif']).default('png'),
        scale: z.number().min(0.1).max(16).default(2),
        quality: z.number().int().min(1).max(100).default(90),
        transparent: z.boolean().default(true),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const board = doc.artboards[0];
      const width = Math.round(board.width * input.scale);
      let pipeline = sharp(Buffer.from(exportSvg(doc)), { density: 72 * input.scale }).resize({
        width,
      });
      if (!input.transparent) pipeline = pipeline.flatten({ background: '#ffffff' });
      const bytes =
        input.format === 'png'
          ? await pipeline.png().toBuffer()
          : input.format === 'jpeg'
            ? await pipeline
                .flatten({ background: '#ffffff' })
                .jpeg({ quality: input.quality })
                .toBuffer()
            : input.format === 'tiff'
              ? await pipeline.tiff().toBuffer()
              : input.format === 'webp'
                ? await pipeline.webp({ quality: input.quality }).toBuffer()
                : await pipeline.gif().toBuffer();
      const meta = await sharp(bytes).metadata();
      return {
        filename: `${doc.name}.${input.format === 'jpeg' ? 'jpg' : input.format}`,
        base64: bytes.toString('base64'),
        width: meta.width ?? width,
        height: meta.height ?? 0,
      };
    }),
  /** Separations preview data (§21). */
  separations: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => separations(normalizeDocument(input.document))),
  /** Preflight (§21). */
  preflight: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        inkLimit: z.number().min(0.5).max(4).default(3),
        availableFonts: z.array(z.string().max(100)).max(2000).optional(),
      }),
    )
    .mutation(async ({ input }) =>
      preflight(normalizeDocument(input.document), {
        inkLimit: input.inkLimit,
        availableFonts: input.availableFonts,
      }),
    ),
  /** Print page plan + rendered print PDF (identical renderer, §21). */
  printDocument: protectedProcedure
    .input(z.object({ document: documentInput, settings: printSettingsInput }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const settings = normalizePrintSettings({ ...defaultPrintSettings(), ...input.settings });
      const plan = planPrintPages(doc, settings);
      const { bytes, notes } = await renderPdf(doc, {
        preset: settings.output === 'separations' ? 'press-quality' : 'high-quality-print',
        marks: settings.marks,
        markOffset: settings.markOffset,
        printSettings: settings,
      });
      return {
        filename: `${doc.name}-print.pdf`,
        base64: Buffer.from(bytes).toString('base64'),
        plan,
        copies: settings.copies,
        collate: settings.collate,
        notes: [
          ...notes,
          settings.output === 'separations'
            ? 'Separations output: press PDF with plate data in separations preview'
            : 'Composite output',
        ],
      };
    }),
  /** Package for print (§1/§21): AI + PDF + report + font notes in a zip. */
  packageDocument: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const zip = new JSZip();
      const ai = await renderPdf(doc, { embedPrivateData: true });
      const pdf = await renderPdf(doc, { preset: 'press-quality' });
      const pkg = packageReport(doc);
      zip.file(`${doc.name}.ai`, ai.bytes);
      zip.file(`${doc.name}.pdf`, pdf.bytes);
      zip.file('package-report.txt', pkg.report);
      if (pkg.links.length) {
        zip.file(
          'links/link-report.txt',
          pkg.links
            .map(
              (link) =>
                `${link.name}\t${link.embedded ? 'embedded' : link.path}\t${link.status}\t${link.effectivePpi} ppi effective`,
            )
            .join('\n'),
        );
        for (const link of pkg.links)
          zip.file(
            `links/${(link.path.split('/').pop() || link.name).replace(/[^\w. -]+/g, '_')}.txt`,
            `Placed image "${link.name}" is ${link.embedded ? 'embedded in the document' : `linked from ${link.path || '(no path)'}`} (status ${link.status}, ${link.format} ${link.colorSpace}, ${link.naturalWidth}x${link.naturalHeight}px, ${link.effectivePpi} ppi effective). Link files are referenced, not copied, by Dockflow package.`,
          );
      }
      for (const font of pkg.fonts)
        zip.file(
          `fonts/${font}.txt`,
          `Font "${font}" is referenced by ${doc.name}. Font files are not embedded by Dockflow; PDF export subsets standard fonts and outlines are available via Type > Create Outlines.`,
        );
      const base64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
      return { filename: `${doc.name}-package.zip`, base64, files: pkg.files, report: pkg.report };
    }),
  /** Document Setup + Info (§1): colour mode, bleed, metadata, XMP. */
  documentSetup: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        colorMode: z.enum(['rgb', 'cmyk']).optional(),
        bleed: z
          .object({
            top: z.number().min(0).max(2000),
            right: z.number().min(0).max(2000),
            bottom: z.number().min(0).max(2000),
            left: z.number().min(0).max(2000),
          })
          .optional(),
        metadata: z
          .object({
            title: z.string().max(500).optional(),
            author: z.string().max(500).optional(),
            description: z.string().max(4000).optional(),
            keywords: z.array(z.string().max(100)).max(100).optional(),
            copyrightStatus: z.enum(['unknown', 'copyrighted', 'public-domain']).optional(),
            copyrightNotice: z.string().max(1000).optional(),
            copyrightUrl: z.string().max(1000).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      let doc = normalizeDocument(input.document);
      let shifts: { from: string; to: string; name: string }[] = [];
      if (input.colorMode && input.colorMode !== doc.colorMode) {
        const converted = convertColorMode(doc, input.colorMode);
        doc = converted.document;
        shifts = converted.shifts;
      }
      if (input.bleed) doc = { ...doc, bleed: input.bleed };
      if (input.metadata)
        doc = { ...doc, metadata: { ...doc.metadata, ...omitUndefined(input.metadata) } };
      return { document: doc, shifts, statistics: documentStatistics(doc), xmp: buildXmp(doc) };
    }),
};
