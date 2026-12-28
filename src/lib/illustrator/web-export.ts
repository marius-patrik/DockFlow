import { colorToRgba01, rgba01ToHex, usedColors } from './appearance';
import { contrastRatio } from './colour';
import {
  type ExportAsset,
  type ExportFormatRow,
  newId,
  nodeBounds,
  type SliceDef,
  type VectorDocument,
  type VectorNode,
} from './model';

/**
 * Web, interactive & export-assets engine (parity §22/§24, slice 9).
 * Pure planning/transform logic: Export for Screens + Asset Export
 * rows (scales, suffixes, naming templates, icon presets), slices +
 * image maps, Save for Web palettes/colour tables/SVG options,
 * colour-vision simulation, contrast reporting and the accessibility
 * tree. Rendering (sharp/pdf-lib/zip) lives server-side.
 */

export const formatExtension = (format: ExportFormatRow['format']): string =>
  format === 'jpeg' ? 'jpg' : format;

export function defaultExportRows(): ExportFormatRow[] {
  return [
    { format: 'png', scaleMode: 'scale', scale: 1, suffix: '' },
    { format: 'png', scaleMode: 'scale', scale: 2, suffix: '@2x' },
    { format: 'svg', scaleMode: 'scale', scale: 1, suffix: '' },
  ];
}

export interface ExportSize {
  width: number;
  height: number;
  scale: number;
}

/** Resolve one format row against a source box (0.5x/1x/2x/3x/custom, width/height/fit). */
export function resolveExportSize(
  source: { width: number; height: number },
  row: ExportFormatRow,
): ExportSize {
  const w = Math.max(1, source.width);
  const h = Math.max(1, source.height);
  let scale = row.scale > 0 ? row.scale : 1;
  if (row.scaleMode === 'width' && row.width) scale = row.width / w;
  else if (row.scaleMode === 'height' && row.height) scale = row.height / h;
  else if (row.scaleMode === 'fit' && (row.width || row.height)) {
    scale = Math.min(row.width ? row.width / w : Infinity, row.height ? row.height / h : Infinity);
  }
  scale = Math.min(16, Math.max(0.01, scale));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scale,
  };
}

export const sanitizeFilename = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'asset';

/**
 * Naming templates with tokens: {artboard} {asset} {name} {scale}
 * {format} {width} {height} {date}. Unknown tokens stay literal.
 */
export function exportFilename(
  template: string,
  tokens: Record<string, string | number>,
  row: ExportFormatRow,
): string {
  const name = template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in tokens ? String(tokens[key]) : match,
  );
  return `${sanitizeFilename(name)}${row.suffix}.${formatExtension(row.format)}`;
}

export interface PlannedExport {
  targetName: string;
  kind: 'artboard' | 'asset' | 'slice';
  x: number;
  y: number;
  width: number;
  height: number;
  row: ExportFormatRow;
  size: ExportSize;
  filename: string;
  nodeIds?: string[];
}

export function planArtboardExports(
  doc: VectorDocument,
  rowsByArtboard: Record<string, ExportFormatRow[]>,
  template = '{artboard}',
  date = new Date().toISOString().slice(0, 10),
): PlannedExport[] {
  const plans: PlannedExport[] = [];
  for (const board of doc.artboards) {
    for (const row of rowsByArtboard[board.id] ?? rowsByArtboard['*'] ?? defaultExportRows()) {
      const size = resolveExportSize(board, row);
      plans.push({
        targetName: board.name,
        kind: 'artboard',
        x: board.x,
        y: board.y,
        width: board.width,
        height: board.height,
        row,
        size,
        filename: exportFilename(
          template,
          {
            artboard: board.name,
            name: board.name,
            scale: `${row.scale}x`,
            format: row.format,
            width: size.width,
            height: size.height,
            date,
          },
          row,
        ),
      });
    }
  }
  return plans;
}

export function planAssetExports(
  doc: VectorDocument,
  assets: ExportAsset[],
  template = '{asset}',
  date = new Date().toISOString().slice(0, 10),
): PlannedExport[] {
  const plans: PlannedExport[] = [];
  const byId = new Map<string, VectorNode>();
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      byId.set(node.id, node);
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  for (const asset of assets) {
    const nodes = asset.nodeIds.map((id) => byId.get(id)).filter(Boolean) as VectorNode[];
    if (nodes.length === 0) continue;
    const boxes = nodes.map((node) => nodeBounds(node));
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    const width = Math.max(...boxes.map((b) => b.x + b.width)) - x;
    const height = Math.max(...boxes.map((b) => b.y + b.height)) - y;
    for (const row of asset.rows) {
      const size = resolveExportSize({ width, height }, row);
      plans.push({
        targetName: asset.name,
        kind: 'asset',
        x,
        y,
        width,
        height,
        row,
        size,
        filename: exportFilename(
          template,
          {
            asset: asset.name,
            name: asset.name,
            scale: `${row.scale}x`,
            format: row.format,
            width: size.width,
            height: size.height,
            date,
          },
          row,
        ),
        nodeIds: asset.nodeIds,
      });
    }
  }
  return plans;
}

/** Icon export preset sets (favicon / app icon / PWA) as width rows. */
export function iconPresetRows(preset: 'favicon' | 'app-icon' | 'pwa'): ExportFormatRow[] {
  const sizes =
    preset === 'favicon'
      ? [16, 32, 48, 180, 192, 512]
      : preset === 'app-icon'
        ? [40, 58, 60, 80, 87, 120, 152, 167, 180, 1024]
        : [72, 96, 128, 144, 152, 192, 384, 512];
  return sizes.map((size) => ({
    format: 'png' as const,
    scaleMode: 'width' as const,
    scale: 1,
    width: size,
    height: size,
    suffix: `-${size}x${size}`,
  }));
}

/** Collect the selection as a new export asset (Asset Export panel). */
export function collectAsset(
  doc: VectorDocument,
  nodeIds: string[],
  name?: string | undefined,
): VectorDocument {
  const first = doc.nodes.find((n) => nodeIds.includes(n.id));
  const asset: ExportAsset = {
    id: newId('asset'),
    name: name || first?.name || `Asset ${doc.assets.length + 1}`,
    nodeIds,
    rows: defaultExportRows(),
  };
  return { ...doc, assets: [...doc.assets, asset] };
}

/** Slices from the current selection bounds (one per object). */
export function slicesFromSelection(doc: VectorDocument, nodeIds: string[]): SliceDef[] {
  return doc.nodes
    .filter((n) => nodeIds.includes(n.id))
    .map((node, i) => {
      const b = nodeBounds(node);
      return {
        id: newId('slice'),
        name: node.name || `Slice ${i + 1}`,
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        type: 'image' as const,
      };
    });
}

/** Slices from guides: the grid cells the guides cut the artboard into. */
export function slicesFromGuides(doc: VectorDocument): SliceDef[] {
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const xs = [
    board.x,
    ...doc.guides
      .filter((g) => g.orientation === 'vertical')
      .map((g) => g.position)
      .filter((x) => x > board.x && x < board.x + board.width)
      .sort((a, b) => a - b),
    board.x + board.width,
  ];
  const ys = [
    board.y,
    ...doc.guides
      .filter((g) => g.orientation === 'horizontal')
      .map((g) => g.position)
      .filter((y) => y > board.y && y < board.y + board.height)
      .sort((a, b) => a - b),
    board.y + board.height,
  ];
  const slices: SliceDef[] = [];
  for (let r = 0; r < ys.length - 1; r++) {
    for (let c = 0; c < xs.length - 1; c++) {
      slices.push({
        id: newId('slice'),
        name: `Slice ${r + 1}-${c + 1}`,
        x: xs[c],
        y: ys[r],
        width: xs[c + 1] - xs[c],
        height: ys[r + 1] - ys[r],
        type: 'image',
      });
    }
  }
  return slices;
}

const escAttr = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Image-map HTML for slices + hyperlink objects: rectangle areas from
 * slices, polygon areas from hyperlink object bounds (Attributes).
 */
export function imageMapHtml(
  doc: VectorDocument,
  imageSrc: string,
  mapName = 'dockflow-map',
): string {
  const areas: string[] = [];
  for (const slice of doc.slices) {
    if (!slice.url && !slice.altText) continue;
    areas.push(
      `  <area shape="rect" coords="${[slice.x, slice.y, slice.x + slice.width, slice.y + slice.height].map(Math.round).join(',')}" href="${escAttr(slice.url ?? '#')}"${slice.target ? ` target="${escAttr(slice.target)}"` : ''} alt="${escAttr(slice.altText ?? slice.name)}">`,
    );
  }
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.hyperlink) {
        const b = nodeBounds(node);
        const points = [
          [b.x, b.y],
          [b.x + b.width, b.y],
          [b.x + b.width, b.y + b.height],
          [b.x, b.y + b.height],
        ]
          .map(([x, y]) => `${Math.round(x)},${Math.round(y)}`)
          .join(',');
        areas.push(
          `  <area shape="poly" coords="${points}" href="${escAttr(node.hyperlink)}" alt="${escAttr(node.altText ?? node.name)}">`,
        );
      }
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return [
    `<img src="${escAttr(imageSrc)}" usemap="#${escAttr(mapName)}" alt="${escAttr(doc.metadata.title || doc.name)}">`,
    `<map name="${escAttr(mapName)}">`,
    ...areas,
    '</map>',
    '',
  ].join('\n');
}

/** SVG id/class slug from a layer/object name (unique-ified by caller). */
export function svgSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'object';
}

export type PaletteMethod = 'perceptual' | 'selective' | 'adaptive' | 'web';

/**
 * Save for Web palette reduction over the document's used colours.
 * Perceptual/selective/adaptive rank by frequency + colour distance
 * (median-cut); web snaps to the 216-colour web palette.
 */
export function quantizePalette(
  colors: string[],
  count: number,
  method: PaletteMethod,
): { palette: string[]; mapping: Record<string, string> } {
  const unique = [...new Set(colors.map((c) => c.toLowerCase()))];
  const target = Math.max(2, Math.min(256, count));
  if (method === 'web') {
    const snap = (v: number) => Math.round((v * 255) / 51) * 51;
    const mapping: Record<string, string> = {};
    for (const color of unique) {
      const { r, g, b } = colorToRgba01(color);
      mapping[color] = rgba01ToHex({
        r: snap(r) / 255,
        g: snap(g) / 255,
        b: snap(b) / 255,
        a: 1,
      });
    }
    return { palette: [...new Set(Object.values(mapping))].slice(0, target), mapping };
  }
  // Median-cut in RGB (perceptual weights green highest).
  interface Box {
    colors: string[];
  }
  const channel = (color: string, ch: number) => {
    const { r, g, b } = colorToRgba01(color);
    return [r * 0.9, g * 1.2, b * 0.7][ch];
  };
  let boxes: Box[] = [{ colors: unique }];
  while (boxes.length < target) {
    let splitIndex = -1;
    let splitRange = 0;
    let splitChannel = 0;
    boxes.forEach((box, i) => {
      if (box.colors.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        const values = box.colors.map((c) => channel(c, ch));
        const range = Math.max(...values) - Math.min(...values);
        if (range > splitRange) {
          splitRange = range;
          splitIndex = i;
          splitChannel = ch;
        }
      }
    });
    if (splitIndex < 0) break;
    const box = boxes[splitIndex];
    const sorted = [...box.colors].sort(
      (a, b) => channel(a, splitChannel) - channel(b, splitChannel),
    );
    const mid = Math.floor(sorted.length / 2);
    boxes = [
      ...boxes.slice(0, splitIndex),
      { colors: sorted.slice(0, mid) },
      { colors: sorted.slice(mid) },
      ...boxes.slice(splitIndex + 1),
    ];
  }
  const palette: string[] = [];
  const mapping: Record<string, string> = {};
  for (const box of boxes) {
    if (box.colors.length === 0) continue;
    const avg = box.colors.reduce(
      (acc, color) => {
        const { r, g, b } = colorToRgba01(color);
        return { r: acc.r + r, g: acc.g + g, b: acc.b + b };
      },
      { r: 0, g: 0, b: 0 },
    );
    const representative =
      method === 'selective' && box.colors.length > 1
        ? box.colors[0]
        : rgba01ToHex({
            r: avg.r / box.colors.length,
            g: avg.g / box.colors.length,
            b: avg.b / box.colors.length,
            a: 1,
          });
    palette.push(representative);
    for (const color of box.colors) mapping[color] = representative;
  }
  return { palette, mapping };
}

export interface SvgWebOptions {
  decimals: number;
  minify: boolean;
  responsive: boolean;
  cssMode: 'presentation-attributes' | 'style-attributes' | 'style-element';
  /** Embed fonts as @font-face data (server supplies the CSS) vs outline note. */
  fontMode: 'embed' | 'outline' | 'system';
  fontCss?: string;
  /** Embed linked images (already data URLs in export) vs link. */
  embedImages: boolean;
}

/** Save for Web SVG options applied to exported SVG markup. */
export function optimizeSvg(svg: string, options: SvgWebOptions): string {
  let out = svg;
  const decimals = Math.max(0, Math.min(6, options.decimals));
  out = out.replace(/-?\d+\.\d+/g, (match) => {
    const value = Number(match);
    return Number.isFinite(value) ? String(Number(value.toFixed(decimals))) : match;
  });
  if (options.cssMode === 'style-attributes') {
    out = out.replace(
      /\s(fill|stroke|opacity|fill-opacity|stroke-opacity)="([^"]+)"/g,
      (_m, prop: string, value: string) => ` style="${prop}:${value}"`,
    );
    // Merge duplicate style attributes on one tag.
    out = out.replace(/<[^>]+>/g, (tag) => {
      const styles = [...tag.matchAll(/\sstyle="([^"]+)"/g)].map((m) => m[1]);
      if (styles.length < 2) return tag;
      let first = true;
      return tag.replace(/\sstyle="[^"]+"/g, () => {
        if (first) {
          first = false;
          return ` style="${styles.join(';')}"`;
        }
        return '';
      });
    });
  } else if (options.cssMode === 'style-element') {
    const classes = new Map<string, string>();
    out = out.replace(/<path([^>]*?)\sfill="([^"]+)"([^>]*?)\/>/g, (_m, pre, fill, post) => {
      if (!classes.has(fill)) classes.set(fill, `f${classes.size}`);
      return `<path${pre} class="${classes.get(fill)}"${post}/>`;
    });
    if (classes.size > 0) {
      const css = [...classes.entries()].map(([fill, cls]) => `.${cls}{fill:${fill}}`).join('');
      out = out.replace(/(<svg[^>]*>)/, `$1<style>${css}</style>`);
    }
  }
  if (options.fontMode === 'embed' && options.fontCss) {
    out = out.replace(/(<svg[^>]*>)/, `$1<style>${options.fontCss}</style>`);
  }
  if (!options.embedImages) {
    out = out.replace(/href="data:image\/[^"]+"/g, 'href="" data-dockflow-linked-image="true"');
  }
  if (options.responsive) {
    out = out.replace(/(<svg[^>]*?)\swidth="[^"]*"\sheight="[^"]*"/, '$1');
  }
  if (options.minify) {
    out = out
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  return out;
}

/**
 * Animated SVG/CSS export (documented scope): repeat/blend artwork
 * gets a CSS pulse/fade animation class; geometry stays the evaluated
 * static artwork, animation is presentation-only.
 */
export function animatedSvgMarkup(svg: string, mode: 'pulse' | 'fade' | 'spin'): string {
  const keyframes =
    mode === 'pulse'
      ? '@keyframes dockflow-anim{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}'
      : mode === 'fade'
        ? '@keyframes dockflow-anim{0%,100%{opacity:1}50%{opacity:.55}}'
        : '@keyframes dockflow-anim{from{transform:rotate(0)}to{transform:rotate(360deg)}}';
  const style = `<style>${keyframes}.dockflow-animated{transform-origin:center;animation:dockflow-anim 2.4s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.dockflow-animated{animation:none}}</style>`;
  return svg
    .replace(/(<svg[^>]*>)/, `$1${style}`)
    .replace(/<g(\s|>)/g, '<g class="dockflow-animated"$1');
}

export type ColourVisionType = 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

const VISION_MATRICES: Record<ColourVisionType, number[]> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

/** Colour-vision simulation preview for one colour (parity §24). */
export function simulateColourVision(color: string, type: ColourVisionType): string {
  const { r, g, b } = colorToRgba01(color);
  const m = VISION_MATRICES[type];
  return rgba01ToHex({
    r: m[0] * r + m[1] * g + m[2] * b,
    g: m[3] * r + m[4] * g + m[5] * b,
    b: m[6] * r + m[7] * g + m[8] * b,
    a: 1,
  });
}

export function simulateDocumentPalette(
  doc: VectorDocument,
  type: ColourVisionType,
): { from: string; to: string }[] {
  return usedColors(doc).map((from) => ({ from, to: simulateColourVision(from, type) }));
}

/** Contrast checker: text colour against background fills (WCAG). */
export function textContrastReport(
  pairs: { label: string; foreground: string; background: string }[],
): { label: string; ratio: number; passesAA: boolean; passesAAA: boolean }[] {
  return pairs.map((pair) => {
    const ratio = contrastRatio(pair.foreground, pair.background);
    return { label: pair.label, ratio, passesAA: ratio >= 4.5, passesAAA: ratio >= 7 };
  });
}

export interface AccessibilityNode {
  id: string;
  role: string;
  label: string;
  decorative: boolean;
  hyperlink?: string | undefined;
  depth: number;
}

/** Canvas object tree for the accessibility tree, mirroring layer order. */
export function accessibilityTree(doc: VectorDocument): AccessibilityNode[] {
  const out: AccessibilityNode[] = doc.artboards.map((board) => ({
    id: board.id,
    role: 'figure',
    label: board.altText || board.name,
    decorative: false,
    depth: 0,
  }));
  const walk = (nodes: VectorNode[], depth: number) => {
    for (const node of nodes) {
      out.push({
        id: node.id,
        role:
          node.kind === 'text'
            ? 'text'
            : node.kind === 'image'
              ? 'img'
              : node.kind === 'group'
                ? 'group'
                : 'graphics-symbol',
        label: node.decorative ? '' : node.altText || node.name,
        decorative: node.decorative ?? false,
        hyperlink: node.hyperlink,
        depth,
      });
      if (node.kind === 'group') walk(node.children, depth + 1);
    }
  };
  walk(doc.nodes, 1);
  return out;
}

/** Set alt text / decorative / hyperlink on one object (Attributes). */
export function setObjectWebAttributes(
  doc: VectorDocument,
  nodeId: string,
  attrs: {
    altText?: string | undefined;
    decorative?: boolean | undefined;
    hyperlink?: string | undefined;
  },
): VectorDocument {
  const map = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.id === nodeId) return { ...node, ...attrs } as VectorNode;
      if (node.kind === 'group') return { ...node, children: map(node.children) };
      return node;
    });
  return { ...doc, nodes: map(doc.nodes) };
}

/* ---- Slice 36: §22 remainder (slice tool, colour-table editing,
   PDF hyperlink targets, batch-export progress model) ---- */

export interface SliceDragOptions {
  /** Snap edges to whole pixels (web slices export on pixel bounds). */
  snapToPixel?: boolean | undefined;
  /** Shift-drag: constrain to a square from the start corner. */
  square?: boolean | undefined;
  /** Alt-drag: grow from the centre. */
  fromCentre?: boolean | undefined;
  name?: string | undefined;
  type?: SliceDef['type'] | undefined;
}

/**
 * Canvas Slice tool geometry: a drag (any direction) becomes a slice.
 * Sub-2px drags are clicks and produce no slice (Illustrator behaviour:
 * a click with the Slice tool does nothing). Edges snap to whole
 * pixels by default so exported slice images tile without seams.
 */
export function sliceFromDrag(
  doc: VectorDocument,
  start: { x: number; y: number },
  end: { x: number; y: number },
  options: SliceDragOptions = {},
): SliceDef | null {
  let dx = end.x - start.x;
  let dy = end.y - start.y;
  if (options.square) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || 1) * side;
    dy = Math.sign(dy || 1) * side;
  }
  let x = options.fromCentre ? start.x - Math.abs(dx) : Math.min(start.x, start.x + dx);
  let y = options.fromCentre ? start.y - Math.abs(dy) : Math.min(start.y, start.y + dy);
  let width = options.fromCentre ? Math.abs(dx) * 2 : Math.abs(dx);
  let height = options.fromCentre ? Math.abs(dy) * 2 : Math.abs(dy);
  if (options.snapToPixel !== false) {
    const x2 = Math.round(x + width);
    const y2 = Math.round(y + height);
    x = Math.round(x);
    y = Math.round(y);
    width = x2 - x;
    height = y2 - y;
  }
  if (width < 2 || height < 2) return null;
  return {
    id: newId('slice'),
    name: options.name || `Slice ${doc.slices.length + 1}`,
    x,
    y,
    width,
    height,
    type: options.type ?? 'image',
  };
}

/** Apply a Slice-tool drag to the document (no-op on a click). */
export function addSliceFromDrag(
  doc: VectorDocument,
  start: { x: number; y: number },
  end: { x: number; y: number },
  options: SliceDragOptions = {},
): { document: VectorDocument; slice: SliceDef | null } {
  const slice = sliceFromDrag(doc, start, end, options);
  if (!slice) return { document: doc, slice: null };
  return { document: { ...doc, slices: [...doc.slices, slice] }, slice };
}

/** Slice Options editing: name/URL/target/alt/background/type + geometry. */
export function updateSliceOptions(
  doc: VectorDocument,
  sliceId: string,
  patch: Partial<Omit<SliceDef, 'id'>>,
): VectorDocument {
  return {
    ...doc,
    slices: doc.slices.map((slice) => {
      if (slice.id !== sliceId) return slice;
      const next = { ...slice, ...patch, id: slice.id };
      next.width = Math.max(1, Math.round(next.width));
      next.height = Math.max(1, Math.round(next.height));
      next.x = Math.round(next.x);
      next.y = Math.round(next.y);
      if (!next.name.trim()) next.name = slice.name;
      return next;
    }),
  };
}

/** Normalise a user-typed colour-table entry to #rrggbb, or null. */
export function normalizeHexColour(value: string): string | null {
  const text = value.trim().toLowerCase();
  const short = /^#?([0-9a-f]{3})$/.exec(text);
  if (short) {
    const [r, g, b] = short[1];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const full = /^#?([0-9a-f]{6})$/.exec(text);
  return full ? `#${full[1]}` : null;
}

export interface ColourTableResult {
  palette: string[];
  mapping: Record<string, string>;
  applied: { from: string; to: string }[];
  ignored: { from: string; to: string; reason: 'invalid' | 'locked' | 'unknown' }[];
}

/**
 * Save for Web colour-table editing: user edits (palette colour → new
 * colour) applied over the quantised mapping. Locked entries refuse
 * edits (Illustrator lock), invalid hex is reported, never applied.
 */
export function applyColourTableEdits(
  palette: string[],
  mapping: Record<string, string>,
  edits: Record<string, string>,
  locked: string[] = [],
): ColourTableResult {
  const lockedSet = new Set(locked.map((c) => c.toLowerCase()));
  const nextMapping = { ...mapping };
  const applied: ColourTableResult['applied'] = [];
  const ignored: ColourTableResult['ignored'] = [];
  const paletteSet = new Set(palette.map((c) => c.toLowerCase()));
  for (const [rawFrom, rawTo] of Object.entries(edits)) {
    const from = normalizeHexColour(rawFrom);
    const to = normalizeHexColour(rawTo);
    if (!from || !to) {
      ignored.push({ from: rawFrom, to: rawTo, reason: 'invalid' });
      continue;
    }
    if (lockedSet.has(from)) {
      ignored.push({ from, to, reason: 'locked' });
      continue;
    }
    if (
      !paletteSet.has(from) &&
      !Object.values(nextMapping).some((v) => v.toLowerCase() === from)
    ) {
      ignored.push({ from, to, reason: 'unknown' });
      continue;
    }
    for (const key of Object.keys(nextMapping)) {
      if (nextMapping[key].toLowerCase() === from) nextMapping[key] = to;
    }
    applied.push({ from, to });
  }
  const nextPalette = palette.map((colour) => {
    const hit = applied.find((a) => a.from === colour.toLowerCase());
    return hit ? hit.to : colour.toLowerCase();
  });
  return { palette: [...new Set(nextPalette)], mapping: nextMapping, applied, ignored };
}

export interface ColourTableRow {
  colour: string;
  editedTo: string | null;
  locked: boolean;
  /** Document colours quantised onto this entry. */
  sources: number;
}

/** Rows for the colour-table editor UI (swatch, edit, lock, usage). */
export function colourTableRows(
  palette: string[],
  mapping: Record<string, string>,
  edits: Record<string, string> = {},
  locked: string[] = [],
): ColourTableRow[] {
  const lockedSet = new Set(locked.map((c) => c.toLowerCase()));
  return palette.map((colour) => {
    const key = colour.toLowerCase();
    const edited = Object.entries(edits).find(([from]) => normalizeHexColour(from) === key);
    return {
      colour: key,
      editedTo: edited ? normalizeHexColour(edited[1]) : null,
      locked: lockedSet.has(key),
      sources: Object.values(mapping).filter((v) => v.toLowerCase() === key).length,
    };
  });
}

export interface HyperlinkTarget {
  kind: 'object' | 'slice';
  id: string;
  name: string;
  url: string;
  altText: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Every hyperlink in the document with its bounds: objects (Attributes
 * panel) + slices with URLs. One source for SVG <a>, image maps and
 * PDF link annotations, so all three exports agree.
 */
export function hyperlinkTargets(doc: VectorDocument): HyperlinkTarget[] {
  const targets: HyperlinkTarget[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.hyperlink?.trim() && node.visible) {
        const b = nodeBounds(node);
        targets.push({
          kind: 'object',
          id: node.id,
          name: node.name,
          url: node.hyperlink.trim(),
          altText: node.altText ?? node.name,
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
        });
      }
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  for (const slice of doc.slices) {
    if (!slice.url?.trim()) continue;
    targets.push({
      kind: 'slice',
      id: slice.id,
      name: slice.name,
      url: slice.url.trim(),
      altText: slice.altText ?? slice.name,
      x: slice.x,
      y: slice.y,
      width: slice.width,
      height: slice.height,
    });
  }
  return targets;
}

/** Hyperlink targets intersecting one artboard, clipped to it (PDF page). */
export function hyperlinkTargetsForBoard(
  doc: VectorDocument,
  board: { x: number; y: number; width: number; height: number },
): HyperlinkTarget[] {
  return hyperlinkTargets(doc)
    .map((target) => {
      const x = Math.max(target.x, board.x);
      const y = Math.max(target.y, board.y);
      const width = Math.min(target.x + target.width, board.x + board.width) - x;
      const height = Math.min(target.y + target.height, board.y + board.height) - y;
      return { ...target, x, y, width, height };
    })
    .filter((target) => target.width > 0 && target.height > 0);
}

export type BatchExportPhase =
  'queued' | 'rendering' | 'archiving' | 'done' | 'failed' | 'cancelled';

export interface BatchExportProgress {
  phase: BatchExportPhase;
  total: number;
  completed: number;
  currentFile: string | null;
  files: { filename: string; bytes: number }[];
  totalBytes: number;
  /** 0..100, archiving counts as the final step. */
  percent: number;
  error: string | null;
}

export function createBatchProgress(total: number): BatchExportProgress {
  return {
    phase: total > 0 ? 'queued' : 'done',
    total,
    completed: 0,
    currentFile: null,
    files: [],
    totalBytes: 0,
    percent: total > 0 ? 0 : 100,
    error: null,
  };
}

/** Pure progress reducer shared by the server job + panel readout. */
export function advanceBatchProgress(
  state: BatchExportProgress,
  event:
    | { type: 'start-file'; filename: string }
    | { type: 'finish-file'; filename: string; bytes: number }
    | { type: 'archiving' }
    | { type: 'done' }
    | { type: 'failed'; error: string }
    | { type: 'cancelled' },
): BatchExportProgress {
  if (state.phase === 'done' || state.phase === 'failed' || state.phase === 'cancelled') {
    return state;
  }
  switch (event.type) {
    case 'start-file':
      return { ...state, phase: 'rendering', currentFile: event.filename };
    case 'finish-file': {
      const completed = Math.min(state.total, state.completed + 1);
      return {
        ...state,
        phase: 'rendering',
        completed,
        currentFile: null,
        files: [...state.files, { filename: event.filename, bytes: event.bytes }],
        totalBytes: state.totalBytes + event.bytes,
        // Reserve the last 5% for archiving so 100% means downloadable.
        percent: state.total > 0 ? Math.round((completed / state.total) * 95) : 95,
      };
    }
    case 'archiving':
      return {
        ...state,
        phase: 'archiving',
        currentFile: null,
        percent: Math.max(state.percent, 95),
      };
    case 'done':
      return { ...state, phase: 'done', currentFile: null, percent: 100 };
    case 'failed':
      return { ...state, phase: 'failed', currentFile: null, error: event.error };
    case 'cancelled':
      return { ...state, phase: 'cancelled', currentFile: null };
  }
}
