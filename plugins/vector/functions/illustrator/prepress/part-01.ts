/** Part 1 of 2 — split from ../prepress.ts; entry re-exports all parts. */
import { paintBaseColor } from '../appearance';
import { hexToCmyk } from '../colour';
import { evaluateDocument } from '../evaluate';
import {
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type VectorDocument,
  type VectorNode,
} from '../model';
import {
  type InkAlias,
  type InkAliasIssue,
  resolveInkAliases,
} from '../resolve-ink-aliases';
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

export function walk(nodes: VectorNode[], visit: (node: VectorNode) => void): void {
  for (const node of nodes) {
    visit(node);
    if (node.kind === 'group') {
      walk(node.children, visit);
      if (node.opacityMask) walk(node.opacityMask.nodes, visit);
    }
  }
}

export function nodeArea(node: VectorNode): number {
  let area = 0;
  for (const sp of nodeSubpaths(node)) {
    if (!sp.closed) continue;
    const pts = flattenSubpath(sp, 12);
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (a === undefined || b === undefined) continue;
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
 * spot swatch, with coverage and ink-limit readout (§21). Ink aliases
 * (§8/§21) merge a spot ink onto another spot or process plate; invalid
 * aliases are named in `inkAliasIssues` and the ink keeps its own plate. */
export function separations(
  doc: VectorDocument,
  options: {
    convertSpotToProcess?: boolean | undefined;
    inkAliases?: readonly InkAlias[] | undefined;
  } = {},
): {
  plates: InkPlate[];
  totalInkMax: number;
  spotNames: string[];
  inkAliasIssues: InkAliasIssue[];
} {
  const channels = ['Cyan', 'Magenta', 'Yellow', 'Black'] as const;
  const aliasResolution = resolveInkAliases(
    doc.swatches.filter((s) => s.kind === 'spot').map((s) => s.name),
    options.inkAliases ?? [],
  );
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
        const target = aliasResolution.mapping[swatch.name] ?? swatch.name;
        const channel = channels.findIndex((name) => name === target);
        if (channel >= 0) {
          const total = totals[channel];
          if (total && tint * alpha > 0.001) {
            total.objects += 1;
            total.weighted += tint * alpha * area;
            total.area += area;
            total.max = Math.max(total.max, tint * alpha);
            totalInkMax = Math.max(totalInkMax, tint * alpha);
          }
          continue;
        }
        const targetSwatch = doc.swatches.find((s) => s.kind === 'spot' && s.name === target);
        const plate = spots.get(target) ?? {
          color: targetSwatch?.color ?? swatch.color,
          objects: 0,
          weighted: 0,
          area: 0,
          max: 0,
        };
        plate.objects += 1;
        plate.weighted += tint * alpha * area;
        plate.area += area;
        plate.max = Math.max(plate.max, tint * alpha);
        spots.set(target, plate);
        continue;
      }
      const cmyk = hexToCmyk(color);
      const values = [cmyk.c, cmyk.m, cmyk.y, cmyk.k].map((v) => (v / 100) * alpha);
      totalInkMax = Math.max(
        totalInkMax,
        values.reduce((a, b) => a + b, 0),
      );
      values.forEach((value, index) => {
        const total = totals[index];
        if (value <= 0.001 || !total) return;
        total.objects += 1;
        total.weighted += value * area;
        total.area += area;
        total.max = Math.max(total.max, value);
      });
    }
  }
  const plates: InkPlate[] = channels.map((name, index) => {
    const total = totals[index] ?? { objects: 0, weighted: 0, area: 0, max: 0 };
    return {
      name,
      kind: 'process',
      color: plateColors[index] ?? '#000000',
      objects: total.objects,
      coverage: total.area ? total.weighted / total.area : 0,
      maxInk: total.max,
    };
  });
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
  return {
    plates,
    totalInkMax,
    spotNames: [...spots.keys()],
    inkAliasIssues: aliasResolution.issues,
  };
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
