import { paintBaseColor } from './appearance';
import { cmykToHex, hexToCmyk } from './colour';
import { evaluateDocument } from './evaluate';
import {
  type Artboard,
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type VectorDocument,
  type VectorNode,
} from './model';

/** Print & prepress engine (slice 7, parity §1/§21/§26). Pure functions
 * shared by the panel, the server exporters and MCP agents: separations,
 * preflight, print tiling/marks geometry, colour-mode conversion,
 * document statistics, XMP metadata and the package manifest. */

export type VectorFormat =
  'ai' | 'pdf' | 'eps' | 'svg' | 'svgz' | 'dxf' | 'dwg' | 'png' | 'jpeg' | 'unknown';

/** Detect a vector file format by content first, extension second (§1). */
export function detectVectorFormat(
  head: Uint8Array | string,
  filename = '',
): { format: VectorFormat; detail: string } {
  const bytes =
    typeof head === 'string' ? new TextEncoder().encode(head.slice(0, 4096)) : head.slice(0, 4096);
  const text = new TextDecoder('latin1').decode(bytes);
  if (text.startsWith('%PDF-')) {
    const ai = /Adobe Illustrator|AIPrivateData|dockflow-document/i.test(text);
    return { format: ai ? 'ai' : 'pdf', detail: ai ? 'PDF-based AI' : 'PDF document' };
  }
  if (text.startsWith('%!PS-Adobe')) {
    const ai = /Creator: Adobe Illustrator/i.test(text);
    return {
      format: ai ? 'ai' : 'eps',
      detail: ai ? 'legacy EPS-based AI' : 'Encapsulated PostScript',
    };
  }
  if (bytes[0] === 0x1f && bytes[1] === 0x8b)
    return { format: 'svgz', detail: 'gzip-compressed SVG (assumed)' };
  if (/^\s*(<\?xml|<svg|<!DOCTYPE svg)/i.test(text)) return { format: 'svg', detail: 'SVG' };
  if (/^\s*0\s*\nSECTION/.test(text) || text.includes('\nENTITIES'))
    return { format: 'dxf', detail: 'DXF (ASCII)' };
  if (/^AC10\d\d/.test(text))
    return { format: 'dwg', detail: 'DWG (binary, read status documented)' };
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { format: 'png', detail: 'PNG raster' };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { format: 'jpeg', detail: 'JPEG raster' };
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  const byExt: Record<string, VectorFormat> = {
    ai: 'ai',
    ait: 'ai',
    pdf: 'pdf',
    eps: 'eps',
    svg: 'svg',
    svgz: 'svgz',
    dxf: 'dxf',
    dwg: 'dwg',
    png: 'png',
    jpg: 'jpeg',
    jpeg: 'jpeg',
  };
  return { format: byExt[ext] ?? 'unknown', detail: 'detected by extension only' };
}

export interface InkPlate {
  name: string;
  kind: 'process' | 'spot';
  /** Display colour of the plate at full strength. */
  color: string;
  /** Objects painting on this plate. */
  objects: number;
  /** Area-weighted mean coverage 0..1 across painting objects. */
  coverage: number;
  maxInk: number;
}

function walk(nodes: VectorNode[], visit: (node: VectorNode) => void): void {
  for (const node of nodes) {
    visit(node);
    if (node.kind === 'group') {
      walk(node.children, visit);
      if (node.opacityMask) walk(node.opacityMask.nodes, visit);
    }
  }
}

function nodeArea(node: VectorNode): number {
  let area = 0;
  for (const sp of nodeSubpaths(node)) {
    if (!sp.closed) continue;
    const pts = flattenSubpath(sp, 12);
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      sum += a.x * b.y - b.x * a.y;
    }
    area += Math.abs(sum / 2);
  }
  if (area === 0) {
    const b = nodeBounds(node);
    area = Math.max(1, b.width * b.height);
  }
  return area;
}

/** Separations preview data: CMYK process plates + one plate per used
 * spot swatch, with coverage and ink-limit readout (§21). */
export function separations(
  doc: VectorDocument,
  options: { convertSpotToProcess?: boolean | undefined } = {},
): {
  plates: InkPlate[];
  totalInkMax: number;
  spotNames: string[];
} {
  const channels = ['Cyan', 'Magenta', 'Yellow', 'Black'] as const;
  const plateColors = ['#00aeef', '#ec008c', '#fff200', '#000000'];
  const totals = channels.map(() => ({ objects: 0, weighted: 0, area: 0, max: 0 }));
  const spots = new Map<
    string,
    { color: string; objects: number; weighted: number; area: number; max: number }
  >();
  let totalInkMax = 0;
  for (const entry of evaluateDocument(doc, { forPrint: true })) {
    const node = entry.node;
    if (!node.visible) continue;
    const area = nodeArea(node);
    for (const item of node.appearance.items) {
      if (!item.visible || item.paint.type === 'none') continue;
      const color = paintBaseColor(item.paint, doc.swatches);
      if (!color) continue;
      const paint = item.paint;
      const swatch =
        paint.type === 'solid' && paint.swatchId
          ? doc.swatches.find((s) => s.id === paint.swatchId)
          : undefined;
      const alpha = item.opacity * node.appearance.opacity;
      if (swatch?.kind === 'spot' && !options.convertSpotToProcess) {
        const tint = (item.paint.type === 'solid' ? (item.paint.tint ?? 100) : 100) / 100;
        const plate = spots.get(swatch.name) ?? {
          color: swatch.color,
          objects: 0,
          weighted: 0,
          area: 0,
          max: 0,
        };
        plate.objects += 1;
        plate.weighted += tint * alpha * area;
        plate.area += area;
        plate.max = Math.max(plate.max, tint * alpha);
        spots.set(swatch.name, plate);
        continue;
      }
      const cmyk = hexToCmyk(color);
      const values = [cmyk.c, cmyk.m, cmyk.y, cmyk.k].map((v) => (v / 100) * alpha);
      totalInkMax = Math.max(
        totalInkMax,
        values.reduce((a, b) => a + b, 0),
      );
      values.forEach((value, index) => {
        if (value <= 0.001) return;
        totals[index].objects += 1;
        totals[index].weighted += value * area;
        totals[index].area += area;
        totals[index].max = Math.max(totals[index].max, value);
      });
    }
  }
  const plates: InkPlate[] = channels.map((name, index) => ({
    name,
    kind: 'process',
    color: plateColors[index],
    objects: totals[index].objects,
    coverage: totals[index].area ? totals[index].weighted / totals[index].area : 0,
    maxInk: totals[index].max,
  }));
  for (const [name, plate] of spots) {
    plates.push({
      name,
      kind: 'spot',
      color: plate.color,
      objects: plate.objects,
      coverage: plate.area ? plate.weighted / plate.area : 0,
      maxInk: plate.max,
    });
  }
  return { plates, totalInkMax, spotNames: [...spots.keys()] };
}

export interface PreflightIssue {
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  nodeId?: string;
}

/** Preflight checks (§21): missing fonts (against the supplied available
 * list), RGB artwork in a CMYK document, total ink over the limit,
 * hairline strokes, overprinting white, spot usage, live transparency. */
export function preflight(
  doc: VectorDocument,
  options: {
    inkLimit?: number | undefined;
    availableFonts?: string[] | undefined;
    hairlinePt?: number | undefined;
  } = {},
): { issues: PreflightIssue[]; ok: boolean; summary: Record<string, number> } {
  const inkLimit = options.inkLimit ?? 3.0;
  const hairline = options.hairlinePt ?? 0.25;
  const issues: PreflightIssue[] = [];
  const fonts = new Set<string>();
  let transparency = 0;
  walk(doc.nodes, (node) => {
    if (node.kind === 'text') fonts.add(node.character?.fontFamily ?? 'Noto Sans');
    if (node.appearance.opacity < 1 || node.appearance.blendMode) transparency += 1;
    for (const item of node.appearance.items) {
      if (!item.visible) continue;
      if (item.opacity < 1 || item.blendMode !== 'normal') transparency += 1;
      if (item.kind === 'stroke' && item.stroke && item.stroke.weight < hairline) {
        issues.push({
          severity: 'warning',
          code: 'hairline',
          message: `Hairline stroke ${item.stroke.weight}pt on “${node.name}” may drop out in print`,
          nodeId: node.id,
        });
      }
      const color = paintBaseColor(item.paint, doc.swatches);
      if (
        item.overprint &&
        color &&
        hexToCmyk(color).k === 0 &&
        color.toLowerCase() === '#ffffff'
      ) {
        issues.push({
          severity: 'error',
          code: 'overprint-white',
          message: `Overprinting white on “${node.name}” will disappear on press`,
          nodeId: node.id,
        });
      }
    }
  });
  const links = linkInventory(doc);
  for (const link of links) {
    if (link.status === 'missing')
      issues.push({
        severity: 'error',
        code: 'missing-link',
        message: `Linked image “${link.name}” (${link.path || 'no path'}) is missing`,
        nodeId: link.nodeId,
      });
    else if (link.status === 'modified')
      issues.push({
        severity: 'warning',
        code: 'modified-link',
        message: `Linked image “${link.name}” (${link.path || 'no path'}) changed on disk since placement`,
        nodeId: link.nodeId,
      });
    if (link.effectivePpi > 0 && link.effectivePpi < 72)
      issues.push({
        severity: 'error',
        code: 'low-res-image',
        message: `Image “${link.name}” prints at ${link.effectivePpi} ppi effective (below 72 ppi)`,
        nodeId: link.nodeId,
      });
    else if (link.effectivePpi > 0 && link.effectivePpi < 150)
      issues.push({
        severity: 'warning',
        code: 'low-res-image',
        message: `Image “${link.name}” prints at ${link.effectivePpi} ppi effective (below 150 ppi)`,
        nodeId: link.nodeId,
      });
  }
  if (options.availableFonts) {
    const available = new Set(options.availableFonts.map((f) => f.toLowerCase()));
    for (const font of fonts) {
      if (!available.has(font.toLowerCase()))
        issues.push({
          severity: 'error',
          code: 'missing-font',
          message: `Font “${font}” is not available on the server`,
        });
    }
  }
  const sep = separations(doc);
  if (sep.totalInkMax > inkLimit)
    issues.push({
      severity: 'warning',
      code: 'total-ink',
      message: `Maximum total ink ${(sep.totalInkMax * 100).toFixed(0)}% exceeds the ${(inkLimit * 100).toFixed(0)}% limit`,
    });
  if (doc.colorMode === 'cmyk') {
    const rgbSwatches = doc.swatches.filter((s) => s.kind === 'process' && !s.global).length;
    if (rgbSwatches > 0)
      issues.push({
        severity: 'info',
        code: 'rgb-in-cmyk',
        message:
          'CMYK document: RGB colours convert to process CMYK on PDF/X and separations output',
      });
  }
  if (sep.spotNames.length)
    issues.push({
      severity: 'info',
      code: 'spot-colours',
      message: `Spot colours in use: ${sep.spotNames.join(', ')} (convert-to-process is a print option)`,
    });
  if (transparency > 0)
    issues.push({
      severity: 'info',
      code: 'transparency',
      message: `${transparency} object(s) use transparency/blend modes; flattener preset applies to PDF/X-1a and EPS`,
    });
  const summary = {
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    info: issues.filter((i) => i.severity === 'info').length,
    fonts: fonts.size,
    plates: sep.plates.length,
    links: links.length,
    images: links.length,
  };
  return { issues, ok: summary.errors === 0, summary };
}

export interface LinkEntry {
  nodeId: string;
  name: string;
  path: string;
  status: 'ok' | 'modified' | 'missing' | 'embedded';
  embedded: boolean;
  format: string;
  colorSpace: string;
  naturalWidth: number;
  naturalHeight: number;
  placedWidth: number;
  placedHeight: number;
  /** Effective print resolution: natural pixels over placed inches. */
  effectivePpi: number;
}

/** Placed-image link inventory (§15/§21): every image node with its link
 * path, health, embedded state and effective ppi at placed size. */
export function linkInventory(doc: VectorDocument): LinkEntry[] {
  const links: LinkEntry[] = [];
  walk(doc.nodes, (node) => {
    if (node.kind !== 'image') return;
    const ppiX = node.width > 0 ? node.naturalWidth / (node.width / 72) : 0;
    const ppiY = node.height > 0 ? node.naturalHeight / (node.height / 72) : 0;
    links.push({
      nodeId: node.id,
      name: node.name,
      path: node.linkPath ?? '',
      status: node.embedded ? 'embedded' : (node.linkStatus ?? 'ok'),
      embedded: node.embedded,
      format: node.format,
      colorSpace: node.colorSpace,
      naturalWidth: node.naturalWidth,
      naturalHeight: node.naturalHeight,
      placedWidth: node.width,
      placedHeight: node.height,
      effectivePpi: Math.round(Math.min(ppiX, ppiY) * 10) / 10,
    });
  });
  return links;
}

/** Parse a print range like "1, 3-5, 8" against an artboard count (§21). */
export function parsePrintRange(range: string, count: number): number[] {
  if (!range.trim() || range.trim().toLowerCase() === 'all')
    return Array.from({ length: count }, (_, i) => i);
  const picked = new Set<number>();
  for (const part of range.split(',')) {
    const match = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!match) continue;
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    for (let n = Math.min(from, to); n <= Math.max(from, to); n++) {
      if (n >= 1 && n <= count) picked.add(n - 1);
    }
  }
  return [...picked].sort((a, b) => a - b);
}

export type PrintPlacement =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface ScreeningSettings {
  mode: 'host' | 'in-rip';
  resolutionDpi: number;
  frequencyLpi: number;
  angleOffset: number;
  spotFunction: 'round' | 'diamond' | 'ellipse' | 'line' | 'square' | 'cross';
}

export interface PrintSettings {
  copies: number;
  collate: boolean;
  reverseOrder: boolean;
  range: string;
  ignoreArtboards: boolean;
  mediaWidth: number;
  mediaHeight: number;
  orientation: 'portrait' | 'landscape';
  scaleMode: 'fit' | 'custom' | 'tile';
  scalePercent: number;
  tileOverlap: number;
  marks: { trim: boolean; registration: boolean; colorBars: boolean; pageInfo: boolean };
  markOffset: number;
  useDocumentBleed: boolean;
  output: 'composite' | 'separations';
  convertSpotToProcess: boolean;
  overprint: 'preserve' | 'discard' | 'simulate';
  flattener: 'high' | 'medium' | 'low';
  /** Slice-35 fields: optional so stored presets/settings stay valid. */
  placement?: PrintPlacement | undefined;
  placementOffsetX?: number | undefined;
  placementOffsetY?: number | undefined;
  tileMode?: 'imageable' | 'full' | undefined;
  imageableMargin?: number | undefined;
  overprintBlack?: boolean | undefined;
  screening?: Partial<ScreeningSettings> | undefined;
  emulsion?: 'up' | 'down' | undefined;
  polarity?: 'positive' | 'negative' | undefined;
  printerResolutionDpi?: number | undefined;
}

/** PrintSettings with every slice-35 field resolved to a concrete value. */
export type ResolvedPrintSettings = Omit<
  PrintSettings,
  | 'placement'
  | 'placementOffsetX'
  | 'placementOffsetY'
  | 'tileMode'
  | 'imageableMargin'
  | 'overprintBlack'
  | 'screening'
  | 'emulsion'
  | 'polarity'
  | 'printerResolutionDpi'
> & {
  placement: PrintPlacement;
  placementOffsetX: number;
  placementOffsetY: number;
  tileMode: 'imageable' | 'full';
  imageableMargin: number;
  overprintBlack: boolean;
  screening: ScreeningSettings;
  emulsion: 'up' | 'down';
  polarity: 'positive' | 'negative';
  printerResolutionDpi: number;
};

export const defaultScreening = (): ScreeningSettings => ({
  mode: 'in-rip',
  resolutionDpi: 2400,
  frequencyLpi: 150,
  angleOffset: 0,
  spotFunction: 'round',
});

/** Fill slice-35 defaults over any (possibly legacy) print settings. */
export function resolvePrintSettings(settings: PrintSettings): ResolvedPrintSettings {
  return {
    ...settings,
    placement: settings.placement ?? 'center',
    placementOffsetX: settings.placementOffsetX ?? 0,
    placementOffsetY: settings.placementOffsetY ?? 0,
    tileMode: settings.tileMode ?? 'full',
    imageableMargin: settings.imageableMargin ?? 36,
    overprintBlack: settings.overprintBlack ?? false,
    screening: { ...defaultScreening(), ...settings.screening },
    emulsion: settings.emulsion ?? 'up',
    polarity: settings.polarity ?? 'positive',
    printerResolutionDpi: settings.printerResolutionDpi ?? 2400,
  };
}

export const defaultPrintSettings = (): ResolvedPrintSettings => ({
  copies: 1,
  collate: true,
  reverseOrder: false,
  range: 'all',
  ignoreArtboards: false,
  mediaWidth: 595,
  mediaHeight: 842,
  orientation: 'portrait',
  scaleMode: 'fit',
  scalePercent: 100,
  tileOverlap: 18,
  marks: { trim: true, registration: false, colorBars: false, pageInfo: false },
  markOffset: 18,
  useDocumentBleed: true,
  output: 'composite',
  convertSpotToProcess: false,
  overprint: 'preserve',
  flattener: 'high',
  placement: 'center',
  placementOffsetX: 0,
  placementOffsetY: 0,
  tileMode: 'full',
  imageableMargin: 36,
  overprintBlack: false,
  screening: defaultScreening(),
  emulsion: 'up',
  polarity: 'positive',
  printerResolutionDpi: 2400,
});

export interface PrintPage {
  artboardIndex: number;
  artboardName: string;
  /** Source rectangle in document coordinates. */
  source: { x: number; y: number; width: number; height: number };
  mediaWidth: number;
  mediaHeight: number;
  scale: number;
  /** Trim origin inside the media (points from media left/bottom). */
  placement: { x: number; y: number };
  tile?: { column: number; row: number; columns: number; rows: number };
}

/** 9-point placement origin for scaled artwork inside the media (§21). */
export function placementOrigin(
  media: { width: number; height: number },
  artwork: { width: number; height: number },
  placement: PrintPlacement,
  offsetX = 0,
  offsetY = 0,
): { x: number; y: number } {
  const [vertical, horizontal] =
    placement === 'center' ? ['middle', 'center'] : placement.split('-');
  const x =
    horizontal === 'left'
      ? 0
      : horizontal === 'right'
        ? media.width - artwork.width
        : (media.width - artwork.width) / 2;
  const y =
    vertical === 'bottom'
      ? 0
      : vertical === 'top'
        ? media.height - artwork.height
        : (media.height - artwork.height) / 2;
  return { x: x + offsetX, y: y + offsetY };
}

/** Print page plan: range, reverse order, fit/custom scale, tiling with
 * overlap (§21). The PDF exporter renders exactly this plan, so print
 * output and PDF export are identical by construction. */
export function planPrintPages(doc: VectorDocument, input: PrintSettings): PrintPage[] {
  const settings = resolvePrintSettings(input);
  const mediaWidth =
    settings.orientation === 'landscape'
      ? Math.max(settings.mediaWidth, settings.mediaHeight)
      : Math.min(settings.mediaWidth, settings.mediaHeight);
  const mediaHeight =
    settings.orientation === 'landscape'
      ? Math.min(settings.mediaWidth, settings.mediaHeight)
      : Math.max(settings.mediaWidth, settings.mediaHeight);
  const boards: (Artboard & { index: number })[] = settings.ignoreArtboards
    ? [
        {
          id: 'canvas',
          name: 'Whole canvas',
          index: 0,
          ...canvasBounds(doc),
        },
      ]
    : parsePrintRange(settings.range, doc.artboards.length).map((index) => ({
        ...doc.artboards[index],
        index,
      }));
  const pages: PrintPage[] = [];
  for (const board of boards) {
    if (settings.scaleMode === 'tile') {
      // Full-page tiling uses the whole media; imageable tiling keeps each
      // tile inside the printer imageable area (media minus margin).
      const margin = settings.tileMode === 'imageable' ? settings.imageableMargin : 0;
      const tileWidth = Math.max(10, mediaWidth - margin * 2);
      const tileHeight = Math.max(10, mediaHeight - margin * 2);
      const stepX = Math.max(10, tileWidth - settings.tileOverlap);
      const stepY = Math.max(10, tileHeight - settings.tileOverlap);
      const columns = Math.max(1, Math.ceil((board.width - settings.tileOverlap) / stepX));
      const rows = Math.max(1, Math.ceil((board.height - settings.tileOverlap) / stepY));
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          pages.push({
            artboardIndex: board.index,
            artboardName: board.name,
            source: {
              x: board.x + column * stepX,
              y: board.y + row * stepY,
              width: Math.min(tileWidth, board.width - column * stepX),
              height: Math.min(tileHeight, board.height - row * stepY),
            },
            mediaWidth,
            mediaHeight,
            scale: 1,
            placement: { x: margin, y: margin },
            tile: { column, row, columns, rows },
          });
        }
      }
    } else {
      const scale =
        settings.scaleMode === 'fit'
          ? Math.min(mediaWidth / board.width, mediaHeight / board.height)
          : settings.scalePercent / 100;
      pages.push({
        artboardIndex: board.index,
        artboardName: board.name,
        source: { x: board.x, y: board.y, width: board.width, height: board.height },
        mediaWidth,
        mediaHeight,
        scale,
        placement: placementOrigin(
          { width: mediaWidth, height: mediaHeight },
          { width: board.width * scale, height: board.height * scale },
          settings.placement,
          settings.placementOffsetX,
          settings.placementOffsetY,
        ),
      });
    }
  }
  return settings.reverseOrder ? pages.reverse() : pages;
}

function canvasBounds(doc: VectorDocument): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  walk(doc.nodes, (node) => {
    if (node.kind === 'group') return;
    const b = nodeBounds(node);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  });
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 800, height: 600 };
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export interface PrinterMark {
  kind: 'trim' | 'registration' | 'color-bar' | 'page-info';
  /** Line segments in page coordinates (origin top-left of trim box). */
  segments: { x1: number; y1: number; x2: number; y2: number }[];
  circles: { x: number; y: number; r: number }[];
  swatches: { x: number; y: number; size: number; color: string }[];
  text?: { x: number; y: number; value: string } | undefined;
}

/** Printer's marks geometry around a trim box (§21): trim marks,
 * registration targets, colour bars, page info. Renderers (PDF/EPS)
 * draw these verbatim. */
export function printerMarks(
  trim: { width: number; height: number },
  settings: Pick<PrintSettings, 'marks' | 'markOffset'>,
  pageInfo = '',
): PrinterMark[] {
  const marks: PrinterMark[] = [];
  const offset = Math.max(6, settings.markOffset);
  const len = 24;
  const { width: w, height: h } = trim;
  if (settings.marks.trim) {
    const segments: PrinterMark['segments'] = [];
    for (const [cx, cy, sx, sy] of [
      [0, 0, -1, -1],
      [w, 0, 1, -1],
      [0, h, -1, 1],
      [w, h, 1, 1],
    ] as const) {
      segments.push({ x1: cx + sx * offset, y1: cy, x2: cx + sx * (offset + len), y2: cy });
      segments.push({ x1: cx, y1: cy + sy * offset, x2: cx, y2: cy + sy * (offset + len) });
    }
    marks.push({ kind: 'trim', segments, circles: [], swatches: [] });
  }
  if (settings.marks.registration) {
    const circles = [
      { x: w / 2, y: -(offset + 12), r: 9 },
      { x: w / 2, y: h + offset + 12, r: 9 },
      { x: -(offset + 12), y: h / 2, r: 9 },
      { x: w + offset + 12, y: h / 2, r: 9 },
    ];
    const segments = circles.flatMap((c) => [
      { x1: c.x - 14, y1: c.y, x2: c.x + 14, y2: c.y },
      { x1: c.x, y1: c.y - 14, x2: c.x, y2: c.y + 14 },
    ]);
    marks.push({ kind: 'registration', segments, circles, swatches: [] });
  }
  if (settings.marks.colorBars) {
    const colors = [
      '#00aeef',
      '#ec008c',
      '#fff200',
      '#000000',
      '#ff0000',
      '#00ff00',
      '#0000ff',
      '#808080',
    ];
    marks.push({
      kind: 'color-bar',
      segments: [],
      circles: [],
      swatches: colors.map((color, i) => ({
        x: i * 18,
        y: -(offset + 30),
        size: 16,
        color,
      })),
    });
  }
  if (settings.marks.pageInfo) {
    marks.push({
      kind: 'page-info',
      segments: [],
      circles: [],
      swatches: [],
      text: { x: 0, y: h + offset + 24, value: pageInfo },
    });
  }
  return marks;
}

/** Switch document colour mode with a conversion report (§1): colours
 * round-trip through CMYK so out-of-gamut shifts are named, not silent. */
export function convertColorMode(
  doc: VectorDocument,
  mode: 'rgb' | 'cmyk',
): { document: VectorDocument; shifts: { from: string; to: string; name: string }[] } {
  const shifts: { from: string; to: string; name: string }[] = [];
  const convert = (color: string, name: string): string => {
    if (mode === 'rgb') return color;
    // Relative-colorimetric approximation: highly saturated RGB colours
    // sit outside the process CMYK gamut, so saturation compresses
    // toward the printable boundary and the shift is reported by name.
    const match = color.match(/^#([0-9a-f]{6})$/i);
    if (!match) return color;
    const value = Number.parseInt(match[1], 16);
    const channels = [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
    const max = Math.max(...channels);
    const min = Math.min(...channels);
    const saturation = max === 0 ? 0 : (max - min) / max;
    if (saturation <= 0.85) return cmykToHex(hexToCmyk(color));
    const compressed = channels.map((channel) => {
      const pulled = channel + (max - channel) * 0.12;
      return Math.round(Math.min(1, pulled) * 255)
        .toString(16)
        .padStart(2, '0');
    });
    const converted = `#${compressed.join('')}`;
    shifts.push({ from: color, to: converted, name });
    return converted;
  };
  const next: VectorDocument = {
    ...doc,
    colorMode: mode,
    swatches: doc.swatches.map((s) => ({ ...s, color: convert(s.color, s.name) })),
  };
  return { document: next, shifts };
}

/** File-info statistics (§1): objects, paths, anchor points, text, fonts. */
export function documentStatistics(doc: VectorDocument): Record<string, number | string[]> {
  let objects = 0;
  let paths = 0;
  let points = 0;
  let textObjects = 0;
  let groups = 0;
  const fonts = new Set<string>();
  walk(doc.nodes, (node) => {
    objects += 1;
    if (node.kind === 'group') groups += 1;
    if (node.kind === 'text') {
      textObjects += 1;
      fonts.add(node.character?.fontFamily ?? 'Noto Sans');
    }
    if (node.kind !== 'group' && node.kind !== 'symbol') {
      paths += nodeSubpaths(node).length;
      points += nodeSubpaths(node).reduce((sum, sp) => sum + sp.anchors.length, 0);
    }
  });
  return {
    objects,
    groups,
    paths,
    anchorPoints: points,
    textObjects,
    artboards: doc.artboards.length,
    swatches: doc.swatches.length,
    symbols: doc.symbols.length,
    brushes: doc.brushes.length,
    fonts: [...fonts],
  };
}

const escXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** XMP metadata packet from Document Info (§1/§26). */
export function buildXmp(doc: VectorDocument): string {
  const meta = doc.metadata;
  const keywords = meta.keywords.map((k) => `    <rdf:li>${escXml(k)}</rdf:li>`).join('\n');
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escXml(meta.title || doc.name)}</rdf:li></rdf:Alt></dc:title>
   <dc:creator><rdf:Seq><rdf:li>${escXml(meta.author)}</rdf:li></rdf:Seq></dc:creator>
   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escXml(meta.description)}</rdf:li></rdf:Alt></dc:description>
   <dc:subject><rdf:Bag>
${keywords}
   </rdf:Bag></dc:subject>
   <xmp:CreatorTool>Dockflow Vector</xmp:CreatorTool>
   <xmpRights:Marked>${meta.copyrightStatus === 'copyrighted' ? 'True' : 'False'}</xmpRights:Marked>
   <dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${escXml(meta.copyrightNotice)}</rdf:li></rdf:Alt></dc:rights>
   <xmpRights:WebStatement>${escXml(meta.copyrightUrl)}</xmpRights:WebStatement>
   <pdf:Producer>Dockflow</pdf:Producer>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

/** Read Document Info back out of an XMP packet (round-trip partner). */
export function parseXmp(xmp: string): Partial<VectorDocument['metadata']> {
  const pick = (pattern: RegExp) => xmp.match(pattern)?.[1]?.trim() ?? '';
  const unesc = (value: string) =>
    value
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
  const subject = xmp.match(/<dc:subject>([\s\S]*?)<\/dc:subject>/)?.[1] ?? '';
  return {
    title: unesc(pick(/<dc:title>[\s\S]*?<rdf:li[^>]*>([^<]*)<\/rdf:li>/)),
    author: unesc(pick(/<dc:creator>[\s\S]*?<rdf:li>([^<]*)<\/rdf:li>/)),
    description: unesc(pick(/<dc:description>[\s\S]*?<rdf:li[^>]*>([^<]*)<\/rdf:li>/)),
    keywords: [...subject.matchAll(/<rdf:li>([^<]*)<\/rdf:li>/g)].map((m) => unesc(m[1])),
    copyrightNotice: unesc(pick(/<dc:rights>[\s\S]*?<rdf:li[^>]*>([^<]*)<\/rdf:li>/)),
    copyrightUrl: unesc(pick(/<xmpRights:WebStatement>([^<]*)<\/xmpRights:WebStatement>/)),
    copyrightStatus: /<xmpRights:Marked>True<\/xmpRights:Marked>/.test(xmp)
      ? 'copyrighted'
      : 'unknown',
  };
}

/** Package manifest + human report (§1/§21): fonts, spot colours,
 * artboards and the real placed-image link inventory. */
export function packageReport(doc: VectorDocument): {
  fonts: string[];
  spotColors: string[];
  links: LinkEntry[];
  files: string[];
  report: string;
} {
  const stats = documentStatistics(doc);
  const sep = separations(doc);
  const fonts = stats.fonts as string[];
  const links = linkInventory(doc);
  const linkFile = (link: LinkEntry) =>
    `links/${(link.path.split('/').pop() || link.name).replace(/[^\w. -]+/g, '_')}.txt`;
  const files = [
    `${doc.name}.ai`,
    `${doc.name}.pdf`,
    'package-report.txt',
    ...fonts.map((font) => `fonts/${font}.txt`),
    ...(links.length ? ['links/link-report.txt', ...links.map(linkFile)] : []),
  ];
  const report = [
    `Dockflow package report — ${doc.name}`,
    `Colour mode: ${doc.colorMode.toUpperCase()} · Artboards: ${doc.artboards.length} · Raster effects: ${doc.rasterEffectsResolution} ppi`,
    `Bleed (pt): top ${doc.bleed.top}, right ${doc.bleed.right}, bottom ${doc.bleed.bottom}, left ${doc.bleed.left}`,
    `Objects: ${stats.objects} · Paths: ${stats.paths} · Anchor points: ${stats.anchorPoints} · Text objects: ${stats.textObjects}`,
    `Fonts used: ${fonts.length ? fonts.join(', ') : 'none'} (font files are referenced, not embedded; subsetting happens in PDF export)`,
    `Spot colours: ${sep.spotNames.length ? sep.spotNames.join(', ') : 'none'}`,
    `Plates: ${sep.plates.map((p) => p.name).join(', ')} · Max total ink: ${(sep.totalInkMax * 100).toFixed(0)}%`,
    links.length
      ? `Linked images: ${links.length} (${links.filter((l) => l.embedded).length} embedded, ${links.filter((l) => l.status === 'missing').length} missing, ${links.filter((l) => l.status === 'modified').length} modified)`
      : 'Linked images: none placed in this document.',
    ...links.map(
      (link) =>
        `  - ${link.name}: ${link.embedded ? 'embedded' : link.path || '(no path)'} · ${link.status} · ${link.format} ${link.colorSpace} · ${link.naturalWidth}×${link.naturalHeight}px at ${Math.round(link.placedWidth)}×${Math.round(link.placedHeight)}pt · ${link.effectivePpi} ppi effective`,
    ),
  ].join('\n');
  return { fonts, spotColors: sep.spotNames, links, files, report };
}
