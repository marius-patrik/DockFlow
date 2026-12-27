import { omitUndefined } from '../omit-undefined';
import { paintBaseColor } from './appearance';
import { expandStrokeItem } from './brushes';
import { evaluateDocument } from './evaluate';
import {
  gradientStopColor,
  gradientVector,
  sampleGradientAt,
  sampleGradientStops,
} from './gradients';
import {
  type Anchor,
  type Appearance,
  BLEND_MODES,
  type BlendMode,
  createDocument,
  defaultStrokeStyle,
  fillItem,
  newId,
  nodeBounds,
  nodeSubpaths,
  normalizePaint,
  type Paint,
  round,
  type StrokeStyle,
  type Subpath,
  solidPaint,
  strokeItem,
  subpathToPathData,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import { shapeSvgElement } from './shapes';
import { effectiveLayerState } from './structure';
import { svgSlug } from './web-export';

/** SVG import/export for the Vector scene model: path/rect/circle/ellipse/
 * line/polygon/polyline/text/groups, transforms, appearance stacks
 * (multiple fills/strokes as stacked paths), linear/radial gradients and
 * pattern paints via <defs>, full stroke attributes, blend modes, and
 * swatches/graphic styles in <metadata> for round-trip. Server-side via
 * the illustrator router. */

const num = (v: string | undefined, fallback = 0) => {
  const n = Number.parseFloat(v ?? '');
  return Number.isFinite(n) ? n : fallback;
};
function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"|([\w:-]+)\s*=\s*'([^']*)'/g)) {
    out[m[1] ?? m[3]] = (m[2] ?? m[4])
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }
  return out;
}
type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}
function parseTransform(value: string | undefined): Matrix {
  if (!value) return IDENTITY;
  let result = IDENTITY;
  for (const m of value.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const args = m[2]
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    let t: Matrix = IDENTITY;
    if (m[1] === 'translate') t = [1, 0, 0, 1, args[0] ?? 0, args[1] ?? 0];
    else if (m[1] === 'scale') t = [args[0] ?? 1, 0, 0, args[1] ?? args[0] ?? 1, 0, 0];
    else if (m[1] === 'rotate') {
      const r = ((args[0] ?? 0) * Math.PI) / 180;
      const rot: Matrix = [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
      t =
        args.length >= 3
          ? multiply(multiply([1, 0, 0, 1, args[1], args[2]], rot), [
              1,
              0,
              0,
              1,
              -args[1],
              -args[2],
            ])
          : rot;
    } else if (m[1] === 'matrix' && args.length === 6) t = args as Matrix;
    result = multiply(result, t);
  }
  return result;
}
const apply = (m: Matrix, v: Vec): Vec => ({
  x: m[0] * v.x + m[2] * v.y + m[4],
  y: m[1] * v.x + m[3] * v.y + m[5],
});
function parseDefs(svg: string): Map<string, Paint> {
  const defs = new Map<string, Paint>();
  for (const m of svg.matchAll(/<(linearGradient|radialGradient)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const a = attrs(m[2]);
    if (!a.id) continue;
    const stops = [...m[3].matchAll(/<stop\b([^>]*?)\/?>/g)].map((s) => {
      const sa = attrs(s[1]);
      const style: Record<string, string> = {};
      for (const part of (sa.style ?? '').split(';')) {
        const [k, v] = part.split(':');
        if (k && v) style[k.trim()] = v.trim();
      }
      const offsetRaw = sa.offset ?? '0';
      return {
        offset: offsetRaw.endsWith('%') ? num(offsetRaw) / 100 : num(offsetRaw),
        color: sa['stop-color'] ?? style['stop-color'] ?? '#000000',
        opacity: num(sa['stop-opacity'] ?? style['stop-opacity'], 1),
      };
    });
    if (a['data-dockflow-gradient']) {
      try {
        defs.set(a.id, normalizePaint(JSON.parse(a['data-dockflow-gradient'])));
        continue;
      } catch {
        /* fall through to approximation */
      }
    }
    let angle = 0;
    if (m[1] === 'linearGradient') {
      const dx = num(a.x2, 1) - num(a.x1);
      const dy = num(a.y2) - num(a.y1);
      angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    }
    defs.set(a.id, {
      type: 'gradient',
      gradientType: m[1] === 'linearGradient' ? 'linear' : 'radial',
      angle,
      aspectRatio: 1,
      stops: stops.length
        ? stops
        : [
            { offset: 0, color: '#000000', opacity: 1 },
            { offset: 1, color: '#ffffff', opacity: 1 },
          ],
    });
  }
  for (const m of svg.matchAll(/<pattern\b([^>]*)>([\s\S]*?)<\/pattern>/g)) {
    const a = attrs(m[1]);
    if (!a.id) continue;
    // Dockflow-exported patterns carry their exact definition; foreign
    // patterns approximate from tile size + first two colours found.
    if (a['data-dockflow-gradient']) {
      try {
        defs.set(a.id, normalizePaint(JSON.parse(a['data-dockflow-gradient'])));
        continue;
      } catch {
        /* fall through */
      }
    }
    if (a['data-dockflow-pattern']) {
      try {
        defs.set(a.id, JSON.parse(a['data-dockflow-pattern']) as Paint);
        continue;
      } catch {
        /* fall through to approximation */
      }
    }
    const colours = [...m[2].matchAll(/fill="([^"]+)"/g)].map((c) => c[1]);
    defs.set(a.id, {
      type: 'pattern',
      motif: 'checker',
      foreground: colours[0] ?? '#1c1c1e',
      background: colours[1] ?? '#ffffff',
      scale: Math.max(num(a.width, 16), 2),
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
    });
  }
  return defs;
}
function paintOf(value: string | undefined, defs: Map<string, Paint>): Paint | null {
  if (value === undefined) return null;
  if (value === 'none') return { type: 'none' };
  const ref = value.match(/url\(#([^)]+)\)/);
  if (ref) return defs.get(ref[1]) ?? { type: 'none' };
  return solidPaint(value);
}
function appearanceOf(
  a: Record<string, string>,
  parent: Appearance,
  defs: Map<string, Paint>,
): Appearance {
  const style: Record<string, string> = {};
  for (const part of (a.style ?? '').split(';')) {
    const [k, v] = part.split(':');
    if (k && v) style[k.trim()] = v.trim();
  }
  const pick = (k: string) => a[k] ?? style[k];
  const parentFill = parent.items.find((i) => i.kind === 'fill');
  const parentStroke = parent.items.find((i) => i.kind === 'stroke');
  const fill = paintOf(pick('fill'), defs) ?? parentFill?.paint ?? solidPaint('#000000');
  const stroke = paintOf(pick('stroke'), defs) ?? parentStroke?.paint ?? { type: 'none' as const };
  const blend = pick('mix-blend-mode') as BlendMode | undefined;
  const blendMode = blend && BLEND_MODES.includes(blend) ? blend : 'normal';
  const items = [];
  if (stroke.type !== 'none') {
    const item = strokeItem(stroke, num(pick('stroke-width'), parentStroke?.stroke?.weight ?? 1));
    item.opacity = num(pick('stroke-opacity'), 1);
    item.blendMode = blendMode;
    if (item.stroke) {
      const cap = pick('stroke-linecap');
      const join = pick('stroke-linejoin');
      item.stroke = {
        ...item.stroke,
        cap:
          cap === 'round' || cap === 'square'
            ? cap === 'square'
              ? 'projecting'
              : 'round'
            : 'butt',
        join: join === 'round' || join === 'bevel' ? join : 'miter',
        miterLimit: num(pick('stroke-miterlimit'), 4),
        dash: (pick('stroke-dasharray') ?? '')
          .split(/[\s,]+/)
          .filter(Boolean)
          .map(Number)
          .filter((v) => Number.isFinite(v)),
        dashOffset: num(pick('stroke-dashoffset')),
      };
    }
    items.push(item);
  }
  if (fill.type !== 'none') {
    const item = fillItem(fill);
    item.opacity = num(pick('fill-opacity'), 1);
    item.blendMode = blendMode;
    items.push(item);
  }
  return { items, opacity: num(pick('opacity'), parent.opacity) };
}
/** Parse SVG path data (M/L/H/V/C/S/Q/T/Z, absolute + relative, arcs -> lines). */
export function parsePathData(d: string): Subpath[] {
  const tokens = d.match(/[MLHVCSTQZmlhvcstqzAa]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const subpaths: Subpath[] = [];
  let current: Subpath | null = null;
  let pos: Vec = { x: 0, y: 0 };
  let start: Vec = { x: 0, y: 0 };
  let prevControl: Vec | null = null;
  let cmd = '';
  let i = 0;
  const read = () => Number.parseFloat(tokens[i++] ?? '0');
  const point = (relative: boolean): Vec => {
    const p = { x: read(), y: read() };
    return relative ? { x: pos.x + p.x, y: pos.y + p.y } : p;
  };
  const ensure = () => {
    if (!current) {
      current = { anchors: [{ point: { ...pos } }], closed: false };
      subpaths.push(current);
    }
    return current;
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    const relative = cmd === cmd.toLowerCase() && cmd !== 'Z' && cmd !== 'z';
    switch (cmd.toUpperCase()) {
      case 'M': {
        pos = point(relative);
        start = { ...pos };
        current = { anchors: [{ point: { ...pos } }], closed: false };
        subpaths.push(current);
        cmd = relative ? 'l' : 'L';
        break;
      }
      case 'L':
        pos = point(relative);
        ensure().anchors.push({ point: { ...pos } });
        break;
      case 'H': {
        const v = read();
        pos = { x: relative ? pos.x + v : v, y: pos.y };
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'V': {
        const v = read();
        pos = { x: pos.x, y: relative ? pos.y + v : v };
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'C': {
        const c1 = point(relative);
        const c2 = point(relative);
        const end = point(relative);
        const sp = ensure();
        sp.anchors[sp.anchors.length - 1].outHandle = c1;
        sp.anchors.push({ point: end, inHandle: c2 });
        prevControl = c2;
        pos = end;
        break;
      }
      case 'S': {
        const c2 = point(relative);
        const end = point(relative);
        const sp = ensure();
        if (prevControl) {
          sp.anchors[sp.anchors.length - 1].outHandle = {
            x: 2 * pos.x - prevControl.x,
            y: 2 * pos.y - prevControl.y,
          };
        }
        sp.anchors.push({ point: end, inHandle: c2 });
        prevControl = c2;
        pos = end;
        break;
      }
      case 'Q':
      case 'T': {
        const q: Vec =
          cmd.toUpperCase() === 'Q'
            ? point(relative)
            : prevControl
              ? { x: 2 * pos.x - prevControl.x, y: 2 * pos.y - prevControl.y }
              : { ...pos };
        const end = point(relative);
        const sp = ensure();
        sp.anchors[sp.anchors.length - 1].outHandle = {
          x: pos.x + (2 / 3) * (q.x - pos.x),
          y: pos.y + (2 / 3) * (q.y - pos.y),
        };
        sp.anchors.push({
          point: end,
          inHandle: { x: end.x + (2 / 3) * (q.x - end.x), y: end.y + (2 / 3) * (q.y - end.y) },
        });
        prevControl = q;
        pos = end;
        break;
      }
      case 'A': {
        read();
        read();
        read();
        read();
        read();
        pos = point(relative);
        ensure().anchors.push({ point: { ...pos } });
        break;
      }
      case 'Z':
        if (current) current.closed = true;
        pos = { ...start };
        current = null;
        break;
      default:
        i++;
    }
    if (!'CSQTcsqt'.includes(cmd)) prevControl = null;
  }
  return subpaths.filter((sp) => sp.anchors.length > 0);
}
function transformSubpaths(subpaths: Subpath[], m: Matrix): Subpath[] {
  if (m === IDENTITY) return subpaths;
  const mapAnchor = (a: Anchor): Anchor => ({
    point: apply(m, a.point),
    inHandle: a.inHandle ? apply(m, a.inHandle) : undefined,
    outHandle: a.outHandle ? apply(m, a.outHandle) : undefined,
    smooth: a.smooth,
  });
  return subpaths.map((sp) => ({ closed: sp.closed, anchors: sp.anchors.map(mapAnchor) }));
}
export function importSvg(svg: string, name = 'Imported artwork'): VectorDocument {
  const doc = createDocument(name);
  const root = attrs(svg.match(/<svg[^>]*>/)?.[0] ?? '');
  const viewBox = (root.viewBox ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (viewBox.length === 4) {
    doc.artboards[0] = {
      ...doc.artboards[0],
      x: viewBox[0],
      y: viewBox[1],
      width: viewBox[2],
      height: viewBox[3],
    };
  } else if (root.width && root.height) {
    doc.artboards[0].width = num(root.width, 800);
    doc.artboards[0].height = num(root.height, 600);
  }
  const defs = parseDefs(svg);
  const metadata = svg.match(/<metadata[^>]*data-dockflow="([^"]*)"/)?.[1];
  if (metadata) {
    try {
      const parsed = JSON.parse(decodeURIComponent(metadata)) as Partial<VectorDocument>;
      if (Array.isArray(parsed.swatches)) doc.swatches = parsed.swatches;
      if (Array.isArray(parsed.graphicStyles)) doc.graphicStyles = parsed.graphicStyles;
      if (Array.isArray(parsed.characterStyles)) doc.characterStyles = parsed.characterStyles;
      if (Array.isArray(parsed.paragraphStyles)) doc.paragraphStyles = parsed.paragraphStyles;
      if (Array.isArray(parsed.recentColors)) doc.recentColors = parsed.recentColors;
      if (Array.isArray(parsed.brushes)) doc.brushes = parsed.brushes;
      if (Array.isArray(parsed.symbols)) doc.symbols = parsed.symbols;
      if (Array.isArray(parsed.widthProfiles)) doc.widthProfiles = parsed.widthProfiles;
      if (parsed.transparencyGrid) doc.transparencyGrid = parsed.transparencyGrid;
      if (typeof parsed.rasterEffectsResolution === 'number')
        doc.rasterEffectsResolution = parsed.rasterEffectsResolution;
      if (Array.isArray(parsed.artboards) && parsed.artboards.length > 0)
        doc.artboards = parsed.artboards;
      if (typeof parsed.activeArtboardId === 'string')
        doc.activeArtboardId = parsed.activeArtboardId;
      if (Array.isArray(parsed.artboardPresets)) doc.artboardPresets = parsed.artboardPresets;
      if (Array.isArray(parsed.layers) && parsed.layers.length > 0) doc.layers = parsed.layers;
      if (typeof parsed.activeLayerId === 'string') doc.activeLayerId = parsed.activeLayerId;
      if (Array.isArray(parsed.layerComps)) doc.layerComps = parsed.layerComps;
      doc.pasteRemembersLayers = parsed.pasteRemembersLayers === true;
    } catch {
      /* foreign metadata */
    }
  }
  const nodes: VectorNode[] = [];
  const stack: { matrix: Matrix; appearance: Appearance; layerId?: string }[] = [
    {
      matrix: IDENTITY,
      appearance: { items: [fillItem(solidPaint('#000000'))], opacity: 1 },
    },
  ];
  const tagRe =
    /<(\/?)(g|path|rect|circle|ellipse|line|polygon|polyline|text|use|defs|symbol|clipPath|mask)\b([^>]*?)(\/?)>(?:((?:<tspan[\s\S]*?<\/tspan>)+|[^<]*)<\/text>)?/g;
  let skipDepth = 0;
  for (const m of svg.matchAll(tagRe)) {
    const [, closing, tag, attrText, selfClose, textContent] = m;
    if (tag === 'defs' || tag === 'symbol' || tag === 'clipPath' || tag === 'mask') {
      if (closing) skipDepth = Math.max(0, skipDepth - 1);
      else if (!selfClose) skipDepth++;
      continue;
    }
    if (skipDepth > 0) continue;
    if (closing) {
      if (tag === 'g' && stack.length > 1) stack.pop();
      continue;
    }
    const a = attrs(attrText);
    const parent = stack[stack.length - 1];
    const matrix = multiply(parent.matrix, parseTransform(a.transform));
    const appearance = appearanceOf(a, parent.appearance, defs);
    if (tag === 'g') {
      if (!selfClose)
        stack.push({ matrix, appearance, layerId: a['data-dockflow-layer'] ?? parent.layerId });
      continue;
    }
    const base = {
      id: newId(),
      name: a.id ?? tag,
      appearance,
      visible: true,
      locked: false,
      layerId: parent.layerId ?? doc.activeLayerId,
    };
    if (tag === 'use') {
      const href = (a.href ?? a['xlink:href'] ?? '').replace(/^#/, '');
      const symbol =
        doc.symbols.find(
          (candidate) => `symbol-${candidate.id}` === href || candidate.id === href,
        ) ?? doc.symbols.find((candidate) => href.endsWith(candidate.id));
      if (symbol) {
        const origin = apply(matrix, { x: num(a.x), y: num(a.y) });
        const rotate = a.transform?.match(/rotate\(([-\d.]+)/);
        nodes.push({
          ...base,
          kind: 'symbol',
          name: symbol.name,
          symbolId: symbol.id,
          x: origin.x,
          y: origin.y,
          width: num(a.width, 100),
          height: num(a.height, 100),
          rotation: rotate ? num(rotate[1]) : undefined,
          appearance: { items: [], opacity: num(a.opacity, 1) },
        });
      }
    } else if (tag === 'path') {
      nodes.push({
        ...base,
        kind: 'path',
        subpaths: transformSubpaths(parsePathData(a.d ?? ''), matrix),
      });
    } else if (tag === 'rect' || tag === 'circle' || tag === 'ellipse') {
      const isRect = tag === 'rect';
      const cx = num(a.cx);
      const cy = num(a.cy);
      const rx = tag === 'circle' ? num(a.r) : num(a.rx);
      const ry = tag === 'circle' ? num(a.r) : num(a.ry);
      const x = isRect ? num(a.x) : cx - rx;
      const y = isRect ? num(a.y) : cy - ry;
      const w = isRect ? num(a.width) : rx * 2;
      const h = isRect ? num(a.height) : ry * 2;
      const shapeNode: VectorNode = {
        ...base,
        kind: 'shape',
        shape: isRect ? 'rect' : 'ellipse',
        x,
        y,
        width: w,
        height: h,
      };
      nodes.push(
        matrix === IDENTITY
          ? shapeNode
          : { ...base, kind: 'path', subpaths: transformSubpaths(nodeSubpaths(shapeNode), matrix) },
      );
    } else if (tag === 'line' || tag === 'polygon' || tag === 'polyline') {
      const pts: Vec[] =
        tag === 'line'
          ? [
              { x: num(a.x1), y: num(a.y1) },
              { x: num(a.x2), y: num(a.y2) },
            ]
          : (a.points ?? '')
              .trim()
              .split(/[\s,]+/)
              .filter(Boolean)
              .map(Number)
              .reduce<Vec[]>((acc, v, idx, arr) => {
                if (idx % 2 === 0) acc.push({ x: v, y: arr[idx + 1] ?? 0 });
                return acc;
              }, []);
      nodes.push({
        ...base,
        kind: 'path',
        subpaths: transformSubpaths(
          [{ closed: tag === 'polygon', anchors: pts.map((point) => ({ point })) }],
          matrix,
        ),
      });
    } else if (tag === 'text') {
      const origin = apply(matrix, { x: num(a.x), y: num(a.y) });
      nodes.push({
        ...base,
        kind: 'text',
        text: (textContent ?? '')
          .replace(/<tspan[^>]*>/g, '\n')
          .replace(/<[^>]+>/g, '')
          .trim(),
        x: origin.x,
        y: origin.y,
        fontSize: num(a['font-size'], 24),
        character: omitUndefined({
          fontFamily: a['font-family']?.replace(/['"]/g, '') || undefined,
          tracking: a['letter-spacing']
            ? (num(a['letter-spacing']) / num(a['font-size'], 24)) * 1000
            : undefined,
          underline: a['text-decoration']?.includes('underline') || undefined,
          strikethrough: a['text-decoration']?.includes('line-through') || undefined,
        }),
        paragraph: {
          align:
            a['text-anchor'] === 'middle'
              ? 'center'
              : a['text-anchor'] === 'end'
                ? 'right'
                : 'left',
        },
      });
    }
  }
  doc.nodes = nodes;
  return doc;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
function strokeAttrs(style: StrokeStyle): string {
  const cap = style.cap === 'projecting' ? 'square' : style.cap;
  return [
    `stroke-width="${round(style.weight)}"`,
    `stroke-linecap="${cap}"`,
    `stroke-linejoin="${style.join}"`,
    `stroke-miterlimit="${round(style.miterLimit)}"`,
    style.dash.length ? `stroke-dasharray="${style.dash.map(round).join(' ')}"` : '',
    style.dashOffset ? `stroke-dashoffset="${round(style.dashOffset)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
export interface ExportSvgOptions {
  /** Render region (artboard/asset/slice export); default first artboard. */
  viewBox?: { x: number; y: number; width: number; height: number } | undefined;
  /** Only these top-level nodes (asset export). */
  nodeIds?: string[] | undefined;
  /** Background rect colour (slice/matte background). */
  background?: string | undefined;
}

export function exportSvg(doc: VectorDocument, options: ExportSvgOptions = {}): string {
  const board = options.viewBox ??
    doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600, name: 'Artboard' };
  const defs: string[] = [];
  let defCounter = 0;
  const paintRef = (paint: Paint, node: VectorNode): string => {
    if (paint.type === 'none') return 'none';
    if (paint.type === 'solid') return paintBaseColor(paint, doc.swatches) ?? 'none';
    defCounter += 1;
    const id = `paint-${defCounter}`;
    if (paint.type === 'gradient') {
      const bounds = nodeBounds(node);
      // Midpoint diamonds expand to an extra 50%-mix stop for SVG.
      const expanded = [...paint.stops].sort((a, b) => a.offset - b.offset);
      const withMid: typeof expanded = [];
      expanded.forEach((stop, i) => {
        withMid.push(stop);
        const next = expanded[i + 1];
        if (next && stop.midpoint !== undefined && Math.abs(stop.midpoint - 0.5) > 0.001) {
          const midT = stop.offset + (next.offset - stop.offset) * stop.midpoint;
          const sampled = sampleGradientStops(paint.stops, midT, doc.swatches);
          const hex = `#${[sampled.r, sampled.g, sampled.b]
            .map((v) =>
              Math.round(Math.min(1, Math.max(0, v)) * 255)
                .toString(16)
                .padStart(2, '0'),
            )
            .join('')}`;
          withMid.push({ offset: midT, color: hex, opacity: sampled.a });
        }
      });
      const stops = withMid
        .map((stop) => {
          const color = gradientStopColor(stop, doc.swatches);
          return `<stop offset="${round(stop.offset)}" stop-color="${esc(color)}" stop-opacity="${round(stop.opacity)}"/>`;
        })
        .join('');
      const exact = ` data-dockflow-gradient="${esc(JSON.stringify(paint))}"`;
      if (paint.gradientType === 'freeform' || paint.gradientType === 'mesh') {
        // Sampled cell grid as a pattern; exact paint rides the attribute.
        const cells = 16;
        const cw = Math.max(bounds.width, 1) / cells;
        const ch = Math.max(bounds.height, 1) / cells;
        let rects = '';
        for (let row = 0; row < cells; row++) {
          for (let col = 0; col < cells; col++) {
            const pt = { x: bounds.x + (col + 0.5) * cw, y: bounds.y + (row + 0.5) * ch };
            const c = sampleGradientAt(paint, pt, bounds, doc.swatches);
            const hex = `#${[c.r, c.g, c.b]
              .map((v) =>
                Math.round(Math.min(1, Math.max(0, v)) * 255)
                  .toString(16)
                  .padStart(2, '0'),
              )
              .join('')}`;
            rects += `<rect x="${round(col * cw)}" y="${round(row * ch)}" width="${round(cw + 0.5)}" height="${round(ch + 0.5)}" fill="${hex}" fill-opacity="${round(c.a)}"/>`;
          }
        }
        defs.push(
          `    <pattern id="${id}" width="${round(Math.max(bounds.width, 1))}" height="${round(Math.max(bounds.height, 1))}" patternUnits="userSpaceOnUse" patternTransform="translate(${round(bounds.x)} ${round(bounds.y)})"${exact}>${rects}</pattern>`,
        );
      } else if (paint.gradientType === 'linear') {
        const { start, end } = gradientVector(paint, bounds);
        defs.push(
          `    <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${round(start.x)}" y1="${round(start.y)}" x2="${round(end.x)}" y2="${round(end.y)}"${exact}>${stops}</linearGradient>`,
        );
      } else {
        const cx = paint.vector ? paint.vector.x1 : 0.5;
        const cy = paint.vector ? paint.vector.y1 : 0.5;
        const fx = paint.focal ? paint.focal.x : cx;
        const fy = paint.focal ? paint.focal.y : cy;
        defs.push(
          `    <radialGradient id="${id}" cx="${round(cx)}" cy="${round(cy)}" fx="${round(fx)}" fy="${round(fy)}" r="0.5"${exact}>${stops}</radialGradient>`,
        );
      }
    } else {
      const size = Math.max(paint.scale, 2);
      const tile =
        paint.motif === 'stripes'
          ? `<rect width="${round(size / 2)}" height="${round(size)}" fill="${esc(paint.foreground)}"/>`
          : paint.motif === 'checker'
            ? `<rect width="${round(size / 2)}" height="${round(size / 2)}" fill="${esc(paint.foreground)}"/><rect x="${round(size / 2)}" y="${round(size / 2)}" width="${round(size / 2)}" height="${round(size / 2)}" fill="${esc(paint.foreground)}"/>`
            : paint.motif === 'dots'
              ? `<circle cx="${round(size / 2)}" cy="${round(size / 2)}" r="${round(size * 0.28)}" fill="${esc(paint.foreground)}"/>`
              : `<rect width="${round(size * 0.12)}" height="${round(size)}" fill="${esc(paint.foreground)}"/><rect width="${round(size)}" height="${round(size * 0.12)}" fill="${esc(paint.foreground)}"/>`;
      const background = paint.background
        ? `<rect width="${round(size)}" height="${round(size)}" fill="${esc(paint.background)}"/>`
        : '';
      defs.push(
        `    <pattern id="${id}" width="${round(size)}" height="${round(size)}" patternUnits="userSpaceOnUse" patternTransform="translate(${round(paint.offsetX)} ${round(paint.offsetY)}) rotate(${round(paint.rotation)})" data-dockflow-pattern="${esc(JSON.stringify(paint))}">${background}${tile}</pattern>`,
      );
    }
    return `url(#${id})`;
  };
  const renderNode = (node: VectorNode, indent: string): string[] => {
    const parts = renderNodeRaw(node, indent);
    if (parts.length === 0) return parts;
    // Accessibility + web (§22/§24): alt/title/desc, decorative, hyperlink.
    const label = node.decorative ? '' : (node.altText ?? '');
    const title = label ? `${indent}<title>${esc(label)}</title>` : '';
    const desc = label ? `${indent}<desc>${esc(label)}</desc>` : '';
    const aria = node.decorative
      ? ' aria-hidden="true"'
      : label
        ? ` role="img" aria-label="${esc(label)}"`
        : '';
    if (!node.hyperlink && !label && !node.decorative) return parts;
    const inner = [title, desc, ...parts].filter(Boolean);
    if (node.hyperlink) {
      return [`${indent}<a href="${esc(node.hyperlink)}"${aria}>`, ...inner, `${indent}</a>`];
    }
    return [`${indent}<g${aria}>`, ...inner, `${indent}</g>`];
  };
  const renderNodeRaw = (node: VectorNode, indent: string): string[] => {
    if (!node.visible) return [];
    // Live effects and envelope/blend/repeat containers export as their
    // evaluated artwork (parameters stay in the Dockflow document).
    const isLiveContainer = node.kind === 'group' && (node.envelope || node.blend || node.repeat);
    if (isLiveContainer || (node.appearance.effects ?? []).some((effect) => effect.visible)) {
      return evaluateDocument({ ...doc, nodes: [node] }).flatMap((entry) =>
        renderNode(entry.node, indent),
      );
    }
    if (node.kind === 'group') {
      const attrs: string[] = [`id="${svgSlug(node.name)}" class="${svgSlug(node.name)}"`];
      if (node.appearance.opacity < 1) attrs.push(`opacity="${round(node.appearance.opacity)}"`);
      const styles: string[] = [];
      if (node.appearance.blendMode && node.appearance.blendMode !== 'normal')
        styles.push(`mix-blend-mode:${node.appearance.blendMode}`);
      if (node.appearance.isolateBlending) styles.push('isolation:isolate');
      if (styles.length) attrs.push(`style="${styles.join(';')}"`);
      let children = node.children;
      if (node.clip && children.length > 0) {
        const clipNode = children[children.length - 1];
        defCounter += 1;
        const clipId = `clip-${defCounter}`;
        const clipPaths = nodeSubpaths(clipNode)
          .map((sp) => `      <path d="${subpathToPathData(sp)}"/>`)
          .join('\n');
        defs.push(`    <clipPath id="${clipId}">\n${clipPaths}\n    </clipPath>`);
        attrs.push(`clip-path="url(#${clipId})"`);
        children = node.clipAppearanceRetained ? children : children.slice(0, -1);
      }
      if (node.opacityMask) {
        defCounter += 1;
        const maskId = `mask-${defCounter}`;
        const maskBody = node.opacityMask.nodes
          .flatMap((maskNode) => renderNode(maskNode, '      '))
          .join('\n');
        defs.push(
          `    <mask id="${maskId}" mask-type="luminance" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000">\n${maskBody}\n    </mask>`,
        );
        attrs.push(`mask="url(#${maskId})"`);
        if (node.opacityMask.invert) attrs.push('data-dockflow-mask-invert="true"');
      }
      return [
        `${indent}<g ${attrs.join(' ')}>`,
        ...children.flatMap((child) => renderNode(child, `${indent}  `)),
        `${indent}</g>`,
      ];
    }
    if (node.kind === 'symbol') {
      const transform = node.rotation
        ? ` transform="rotate(${round(node.rotation)} ${round(node.x + node.width / 2)} ${round(node.y + node.height / 2)})"`
        : '';
      const fill = node.overrides?.fillColor ? ` fill="${esc(node.overrides.fillColor)}"` : '';
      const opacity =
        node.appearance.opacity * (node.overrides?.opacity ?? 1) < 1
          ? ` opacity="${round(node.appearance.opacity * (node.overrides?.opacity ?? 1))}"`
          : '';
      return [
        `${indent}<use href="#symbol-${esc(node.symbolId)}" x="${round(node.x)}" y="${round(node.y)}" width="${round(node.width)}" height="${round(node.height)}"${transform}${fill}${opacity}/>`,
      ];
    }
    if (node.kind === 'image') {
      const href = node.src ?? node.linkPath ?? '';
      const crop = node.crop ?? { top: 0, right: 0, bottom: 0, left: 0 };
      const opacity =
        node.appearance.opacity < 1 ? ` opacity="${round(node.appearance.opacity)}"` : '';
      const clip =
        crop.top || crop.right || crop.bottom || crop.left
          ? ` clip-path="inset(${round(crop.top * 100)}% ${round(crop.right * 100)}% ${round(crop.bottom * 100)}% ${round(crop.left * 100)}%)"`
          : '';
      return [
        `${indent}<image id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" href="${esc(href)}" x="${round(node.x)}" y="${round(node.y)}" width="${round(node.width)}" height="${round(node.height)}" preserveAspectRatio="none"${opacity}${clip}/>`,
      ];
    }
    const parts: string[] = [];
    const d = nodeSubpaths(node).map(subpathToPathData).join(' ');
    // Stack stored top-first; SVG paints in document order.
    for (const item of [...node.appearance.items].reverse()) {
      if (!item.visible || item.paint.type === 'none') continue;
      const expanded = expandStrokeItem(doc, node, item);
      if (expanded) {
        // Brush/width strokes export as their expanded artwork.
        for (const expandedNode of expanded) parts.push(...renderNode(expandedNode, indent));
        continue;
      }
      const ref = paintRef(item.paint, node);
      const opacity = round(node.appearance.opacity * item.opacity);
      const blendMode = item.blendMode !== 'normal' ? item.blendMode : node.appearance.blendMode;
      const blend =
        blendMode && blendMode !== 'normal' ? ` style="mix-blend-mode:${blendMode}"` : '';
      if (node.kind === 'text' && !node.glyphSubpaths && item.kind === 'fill') {
        const ch = node.character ?? {};
        const anchor =
          node.paragraph?.align === 'center'
            ? ' text-anchor="middle"'
            : node.paragraph?.align === 'right'
              ? ' text-anchor="end"'
              : '';
        const family = ch.fontFamily ? ` font-family="${esc(ch.fontFamily)}"` : '';
        const spacing = ch.tracking
          ? ` letter-spacing="${round((ch.tracking / 1000) * node.fontSize)}"`
          : '';
        const decoration =
          ch.underline || ch.strikethrough
            ? ` text-decoration="${[ch.underline ? 'underline' : '', ch.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ')}"`
            : '';
        const tspans = node.text
          .split('\n')
          .map(
            (line, i) =>
              `<tspan x="${round(node.x)}" dy="${i === 0 ? 0 : round(ch.leading || node.fontSize * 1.2)}">${esc(line)}</tspan>`,
          )
          .join('');
        parts.push(
          `${indent}<text x="${round(node.x)}" y="${round(node.y)}" font-size="${round(node.fontSize)}"${family}${spacing}${anchor}${decoration} fill="${esc(ref)}" fill-opacity="${opacity}"${blend}>${tspans}</text>`,
        );
      } else if (item.kind === 'fill') {
        const rule =
          node.kind === 'path' && node.fillRule === 'evenodd' ? ' fill-rule="evenodd"' : '';
        const exact = node.kind === 'shape' ? shapeSvgElement(node) : null;
        parts.push(
          exact
            ? `${indent}${exact.replace('/>', ` id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" fill="${esc(ref)}" fill-opacity="${opacity}" stroke="none"${blend}/>`)}`
            : `${indent}<path id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" d="${d}" fill="${esc(ref)}" fill-opacity="${opacity}" stroke="none"${rule}${blend}/>`,
        );
      } else {
        const style = item.stroke ?? defaultStrokeStyle();
        const exactStroke = node.kind === 'shape' ? shapeSvgElement(node) : null;
        parts.push(
          exactStroke
            ? `${indent}${exactStroke.replace('/>', ` id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" fill="none" stroke="${esc(ref)}" stroke-opacity="${opacity}" ${strokeAttrs(style)}${blend}/>`)}`
            : `${indent}<path id="${svgSlug(node.name)}" class="${svgSlug(node.name)}" d="${d}" fill="none" stroke="${esc(ref)}" stroke-opacity="${opacity}" ${strokeAttrs(style)}${blend}/>`,
        );
      }
    }
    return parts;
  };
  // Symbol definitions first so <use> instances resolve; viewBox is the
  // definition bounds, matching instance x/y/width/height placement.
  for (const symbol of doc.symbols) {
    const boxes = symbol.nodes.map((node) => nodeBounds(node));
    const x = boxes.length ? Math.min(...boxes.map((b) => b.x)) : 0;
    const y = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0;
    const width = boxes.length ? Math.max(...boxes.map((b) => b.x + b.width)) - x : 100;
    const height = boxes.length ? Math.max(...boxes.map((b) => b.y + b.height)) - y : 100;
    defs.push(
      `    <symbol id="symbol-${esc(symbol.id)}" viewBox="${round(x)} ${round(y)} ${round(width || 1)} ${round(height || 1)}">`,
      ...symbol.nodes.flatMap((child) => renderNode(child, '      ')),
      '    </symbol>',
    );
  }
  const exportNodes = (
    options.nodeIds ? doc.nodes.filter((node) => options.nodeIds?.includes(node.id)) : doc.nodes
  ).filter((node) => {
    const state = effectiveLayerState(doc, node.layerId);
    return state.visible && state.print;
  });
  const parts = exportNodes.flatMap((node) => [
    `  <g data-dockflow-layer="${esc(node.layerId ?? doc.activeLayerId)}">`,
    ...renderNode(node, '    '),
    '  </g>',
  ]);
  if (options.background) {
    parts.unshift(
      `  <rect x="${board.x}" y="${board.y}" width="${board.width}" height="${board.height}" fill="${esc(options.background)}"/>`,
    );
  }
  const metadata = encodeURIComponent(
    JSON.stringify({
      swatches: doc.swatches,
      graphicStyles: doc.graphicStyles,
      characterStyles: doc.characterStyles,
      paragraphStyles: doc.paragraphStyles,
      brushes: doc.brushes,
      symbols: doc.symbols,
      widthProfiles: doc.widthProfiles,
      transparencyGrid: doc.transparencyGrid,
      rasterEffectsResolution: doc.rasterEffectsResolution,
      recentColors: doc.recentColors,
      artboards: doc.artboards,
      activeArtboardId: doc.activeArtboardId,
      artboardPresets: doc.artboardPresets,
      layers: doc.layers,
      activeLayerId: doc.activeLayerId,
      layerComps: doc.layerComps,
      pasteRemembersLayers: doc.pasteRemembersLayers,
    }),
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${board.x} ${board.y} ${board.width} ${board.height}" width="${board.width}" height="${board.height}">`,
    `  <metadata data-dockflow="${metadata}"/>`,
    ...(defs.length ? ['  <defs>', ...defs, '  </defs>'] : []),
    ...parts,
    '</svg>',
    '',
  ].join('\n');
}
