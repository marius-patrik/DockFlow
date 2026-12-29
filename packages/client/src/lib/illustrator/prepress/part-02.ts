import { cmykToHex, hexToCmyk } from '../colour';
import { type Artboard, nodeBounds, nodeSubpaths, type VectorDocument } from '../model';
import type { LinkEntry, PrintPage, PrintSettings } from './part-01';
import {
  linkInventory,
  parsePrintRange,
  placementOrigin,
  resolvePrintSettings,
  separations,
  walk,
} from './part-01';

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
    : parsePrintRange(settings.range, doc.artboards.length).flatMap((index) => {
        const board = doc.artboards[index];
        return board ? [{ ...board, index }] : [];
      });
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

export function canvasBounds(doc: VectorDocument): {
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
    const value = Number.parseInt(match[1] ?? '0', 16);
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

export const escXml = (value: string) =>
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
    keywords: [...subject.matchAll(/<rdf:li>([^<]*)<\/rdf:li>/g)].map((m) => unesc(m[1] ?? '')),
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
