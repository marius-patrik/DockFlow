import { defaultCharacterAttrs } from '@dockflow/plugin-vector/functions/illustrator/default-character-attrs';
import sharp from 'sharp';
import type { ImageDocument } from './image-core';
import { listFonts } from './list-fonts';
import { listGlyphs } from './list-glyphs';
import { shapeRun } from './shape-run';

/** Photoshop slice 6: type + shapes + paths + frames.
 * Type/shape/frame layers store parameters on the layer and a rendered
 * full-canvas PNG cache in pngBase64, so compositing, masks, styles,
 * clipping and smart filters work unchanged; every parameter update
 * re-renders server-side (SVG rasterised by sharp/librsvg, text measured
 * with the shared HarfBuzz engine from the Vector editor). Rasterising
 * drops the parameters and keeps the pixels. */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}
export type WarpStyle =
  'none' | 'arc' | 'arch' | 'bulge' | 'flag' | 'wave' | 'fish' | 'rise' | 'squeeze' | 'twist';
export interface TextParams {
  text: string;
  x: number;
  y: number;
  /** Paragraph box; absent/0 width = point type (no wrap). */
  boxWidth?: number | undefined;
  boxHeight?: number | undefined;
  fontFamily: string;
  fontSize: number;
  color: Rgb;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  align?: 'left' | 'center' | 'right' | 'justify' | undefined;
  /** Line height multiple of fontSize; 0/absent = 1.2. */
  lineHeight?: number | undefined;
  /** Extra advance per character, px. */
  letterSpacing?: number | undefined;
  underline?: boolean | undefined;
  strikethrough?: boolean | undefined;
  caps?: 'none' | 'all' | 'small' | 'title' | undefined;
  vertical?: boolean | undefined;
  warp?: { style: WarpStyle; bend: number } | undefined;
  /** OpenType feature tags forced on, e.g. ['liga','frac','smcp']. */
  features?: string[] | undefined;
}
export type ShapeKind =
  'rect' | 'rounded-rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'custom-path';
export interface PathPoint {
  x: number;
  y: number;
  /** Bezier handles (absolute); absent = straight segment. */
  inX?: number | undefined;
  inY?: number | undefined;
  outX?: number | undefined;
  outY?: number | undefined;
}
export interface ShapeParams {
  shape: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number | undefined;
  sides?: number | undefined;
  points?: number | undefined;
  innerRadius?: number | undefined; // 0..1 of outer, star
  path?: PathPoint[] | undefined;
  closed?: boolean | undefined;
  fill?:
    | {
        type: 'solid' | 'gradient' | 'none';
        color: Rgb;
        colorB?: Rgb | undefined;
        angle?: number | undefined;
      }
    | undefined;
  stroke?:
    | {
        color: Rgb;
        width: number;
        dash?: number[] | undefined;
        align?: 'inside' | 'center' | 'outside' | undefined;
      }
    | undefined;
  rotation?: number | undefined;
}
export interface FrameParams {
  shape: 'rect' | 'ellipse' | 'rounded-rect';
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number | undefined;
  /** Placed image (data) + placement inside the frame. */
  imagePngBase64?: string | undefined;
  fit?: 'cover' | 'contain' | 'fill' | undefined;
  offsetX?: number | undefined;
  offsetY?: number | undefined;
  scale?: number | undefined;
}
export interface WorkPath {
  id: string;
  name: string;
  points: PathPoint[];
  closed: boolean;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const css = (c: Rgb) => `rgb(${c.r},${c.g},${c.b})`;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

async function svgToPngBase64(svg: string, width: number, height: number): Promise<string> {
  const png = await sharp(Buffer.from(svg), { density: 72 }).resize(width, height).png().toBuffer();
  return png.toString('base64');
}

export function applyCaps(text: string, caps: TextParams['caps']): string {
  if (caps === 'all' || caps === 'small') return text.toUpperCase();
  if (caps === 'title') return text.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  return text;
}

/** Measured advance (px) of one line via HarfBuzz shaping. */
export async function measureText(
  text: string,
  fontFamily: string,
  fontSize: number,
  letterSpacing = 0,
): Promise<number> {
  if (!text) return 0;
  const attrs = defaultCharacterAttrs(fontSize);
  attrs.fontFamily = fontFamily;
  const { advance } = await shapeRun(text, attrs);
  // shapeRun advances are in em units scaled by fontSize.
  return advance * fontSize + letterSpacing * Math.max(0, text.length - 1);
}

/** Greedy word wrap measured with real shaping; returns lines + overflow. */
export async function wrapParagraph(
  params: TextParams,
): Promise<{ lines: string[]; overflow: string }> {
  const text = applyCaps(params.text, params.caps);
  const boxWidth = params.boxWidth ?? 0;
  if (!boxWidth) return { lines: text.split('\n'), overflow: '' };
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      const width = await measureText(
        candidate,
        params.fontFamily,
        params.fontSize,
        params.letterSpacing ?? 0,
      );
      if (width <= boxWidth || !line) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  const lineHeight = params.fontSize * (params.lineHeight || 1.2);
  if (params.boxHeight && lines.length * lineHeight > params.boxHeight) {
    const keep = Math.max(1, Math.floor(params.boxHeight / lineHeight));
    return { lines: lines.slice(0, keep), overflow: lines.slice(keep).join(' ') };
  }
  return { lines, overflow: '' };
}

function warpTransform(params: TextParams): string {
  const warp = params.warp;
  if (!warp || warp.style === 'none' || !warp.bend) return '';
  const bend = clamp(warp.bend, -100, 100) / 100;
  const cx = params.x + (params.boxWidth ?? 0) / 2;
  const cy = params.y;
  switch (warp.style) {
    case 'bulge':
      return `translate(${cx} ${cy}) scale(${1 + bend * 0.3} ${1 + bend * 0.5}) translate(${-cx} ${-cy})`;
    case 'squeeze':
      return `translate(${cx} ${cy}) scale(${1 - bend * 0.3} ${1 + bend * 0.4}) translate(${-cx} ${-cy})`;
    case 'fish':
      return `translate(${cx} ${cy}) scale(${1 + bend * 0.2} ${1 - bend * 0.3}) translate(${-cx} ${-cy})`;
    case 'flag':
    case 'wave':
      return `translate(${cx} ${cy}) skewY(${bend * 12}) translate(${-cx} ${-cy})`;
    case 'rise':
      return `translate(${cx} ${cy}) skewY(${-bend * 18}) translate(${-cx} ${-cy})`;
    case 'twist':
      return `rotate(${bend * 25} ${cx} ${cy})`;
    default:
      return '';
  }
}

export async function renderTextLayer(
  doc: ImageDocument,
  params: TextParams,
): Promise<{ pngBase64: string; overflow: string }> {
  const { lines, overflow } = await wrapParagraph(params);
  const size = params.caps === 'small' ? params.fontSize * 0.8 : params.fontSize;
  const lineHeight = params.fontSize * (params.lineHeight || 1.2);
  const boxWidth = params.boxWidth ?? 0;
  const anchor = params.align === 'center' ? 'middle' : params.align === 'right' ? 'end' : 'start';
  const anchorX =
    params.align === 'center'
      ? params.x + boxWidth / 2
      : params.align === 'right'
        ? params.x + boxWidth
        : params.x;
  const decorations = [
    params.underline ? 'underline' : '',
    params.strikethrough ? 'line-through' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const features = (params.features ?? [])
    .filter((f) => /^[a-z0-9]{4}$/i.test(f))
    .map((f) => `'${f}' 1`)
    .join(',');
  const textAttrs = [
    `font-family="${esc(params.fontFamily)}, sans-serif"`,
    `font-size="${size}"`,
    `fill="${css(params.color)}"`,
    params.bold ? 'font-weight="bold"' : '',
    params.italic ? 'font-style="italic"' : '',
    params.letterSpacing ? `letter-spacing="${params.letterSpacing}"` : '',
    decorations ? `text-decoration="${decorations}"` : '',
    features ? `style="font-feature-settings:${features}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  let body: string;
  const warp = params.warp;
  if (warp && (warp.style === 'arc' || warp.style === 'arch') && warp.bend) {
    // Real arc warp: glyphs follow a circular path (textPath).
    const bend = clamp(warp.bend, -100, 100) / 100;
    const width = Math.max(boxWidth, 200);
    const radius = Math.max(40, width / (2 * Math.max(0.15, Math.abs(bend))));
    const sweep = bend > 0 ? 1 : 0;
    const y = params.y + params.fontSize;
    body = `<defs><path id="warp" d="M ${params.x} ${y} A ${radius} ${radius} 0 0 ${sweep} ${params.x + width} ${y}"/></defs>
      <text ${textAttrs}><textPath href="#warp" startOffset="0">${esc(lines.join(' '))}</textPath></text>`;
  } else if (params.vertical) {
    const chars = lines.join(' ').split('');
    body = chars
      .map(
        (ch, i) =>
          `<text x="${params.x}" y="${params.y + params.fontSize + i * lineHeight}" ${textAttrs}>${esc(ch)}</text>`,
      )
      .join('');
  } else {
    body = lines
      .map((line, i) => {
        const justify =
          params.align === 'justify' && boxWidth && i < lines.length - 1 && line.includes(' ')
            ? ` textLength="${boxWidth}" lengthAdjust="spacing"`
            : '';
        return `<text x="${anchorX}" y="${params.y + params.fontSize + i * lineHeight}" text-anchor="${anchor}"${justify} ${textAttrs}>${esc(line)}</text>`;
      })
      .join('');
    const transform = warpTransform(params);
    if (transform) body = `<g transform="${transform}">${body}</g>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">${body}</svg>`;
  return { pngBase64: await svgToPngBase64(svg, doc.width, doc.height), overflow };
}

export function shapePathData(params: ShapeParams): string {
  const { x, y, width: w, height: h } = params;
  const cx = x + w / 2;
  const cy = y + h / 2;
  switch (params.shape) {
    case 'rect':
      return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
    case 'rounded-rect': {
      const r = clamp(params.radius ?? 12, 0, Math.min(w, h) / 2);
      return `M ${x + r} ${y} H ${x + w - r} A ${r} ${r} 0 0 1 ${x + w} ${y + r} V ${y + h - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + h - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
    }
    case 'ellipse':
      return `M ${x} ${cy} A ${w / 2} ${h / 2} 0 1 0 ${x + w} ${cy} A ${w / 2} ${h / 2} 0 1 0 ${x} ${cy} Z`;
    case 'polygon': {
      const sides = clamp(Math.round(params.sides ?? 6), 3, 64);
      const pts = Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        return `${cx + (w / 2) * Math.cos(a)},${cy + (h / 2) * Math.sin(a)}`;
      });
      return `M ${pts.join(' L ')} Z`;
    }
    case 'star': {
      const points = clamp(Math.round(params.points ?? 5), 3, 64);
      const inner = clamp(params.innerRadius ?? 0.5, 0.05, 0.95);
      const pts = Array.from({ length: points * 2 }, (_, i) => {
        const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? 1 : inner;
        return `${cx + (w / 2) * r * Math.cos(a)},${cy + (h / 2) * r * Math.sin(a)}`;
      });
      return `M ${pts.join(' L ')} Z`;
    }
    case 'line':
      return `M ${x} ${y} L ${x + w} ${y + h}`;
    case 'custom-path':
      return pathData(params.path ?? [], params.closed ?? true);
  }
}

export function pathData(points: PathPoint[], closed: boolean): string {
  if (!points.length) return '';
  let d = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const pt = points[i]!;
    if (prev.outX !== undefined || pt.inX !== undefined) {
      d += ` C ${prev.outX ?? prev.x} ${prev.outY ?? prev.y}, ${pt.inX ?? pt.x} ${pt.inY ?? pt.y}, ${pt.x} ${pt.y}`;
    } else d += ` L ${pt.x} ${pt.y}`;
  }
  if (closed && points.length > 2) {
    const last = points[points.length - 1]!;
    const first = points[0]!;
    if (last.outX !== undefined || first.inX !== undefined) {
      d += ` C ${last.outX ?? last.x} ${last.outY ?? last.y}, ${first.inX ?? first.x} ${first.inY ?? first.y}, ${first.x} ${first.y}`;
    }
    d += ' Z';
  }
  return d;
}

function fillPaint(params: ShapeParams): { defs: string; fill: string } {
  const fill = params.fill ?? { type: 'solid' as const, color: { r: 0, g: 0, b: 0 } };
  if (fill.type === 'none') return { defs: '', fill: 'none' };
  if (fill.type === 'gradient' && fill.colorB) {
    const angle = ((fill.angle ?? 0) * Math.PI) / 180;
    const x2 = 0.5 + Math.cos(angle) / 2;
    const y2 = 0.5 + Math.sin(angle) / 2;
    return {
      defs: `<defs><linearGradient id="g" x1="${1 - x2}" y1="${1 - y2}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${css(fill.color)}"/><stop offset="1" stop-color="${css(fill.colorB)}"/></linearGradient></defs>`,
      fill: 'url(#g)',
    };
  }
  return { defs: '', fill: css(fill.color) };
}

export async function renderShapeLayer(doc: ImageDocument, params: ShapeParams): Promise<string> {
  const { defs, fill } = fillPaint(params);
  const stroke = params.stroke;
  const strokeAttrs = stroke
    ? ` stroke="${css(stroke.color)}" stroke-width="${stroke.width}"${stroke.dash?.length ? ` stroke-dasharray="${stroke.dash.join(' ')}"` : ''} stroke-linejoin="round" stroke-linecap="round"`
    : '';
  const cx = params.x + params.width / 2;
  const cy = params.y + params.height / 2;
  const transform = params.rotation ? ` transform="rotate(${params.rotation} ${cx} ${cy})"` : '';
  const d = shapePathData(params);
  // Stroke alignment: inside/outside via clip of a doubled stroke.
  let body: string;
  if (stroke && stroke.align && stroke.align !== 'center') {
    const clipId = stroke.align === 'inside' ? 'clipIn' : 'clipOut';
    const clip =
      stroke.align === 'inside'
        ? `<clipPath id="${clipId}"><path d="${d}"/></clipPath>`
        : `<clipPath id="${clipId}"><path d="M0 0H${doc.width}V${doc.height}H0Z ${d}" clip-rule="evenodd"/></clipPath>`;
    body = `<defs>${clip}</defs><path d="${d}" fill="${fill}"${transform}/><g clip-path="url(#${clipId})"${transform}><path d="${d}" fill="none" stroke="${css(stroke.color)}" stroke-width="${stroke.width * 2}"${stroke.dash?.length ? ` stroke-dasharray="${stroke.dash.join(' ')}"` : ''} stroke-linejoin="round"/></g>`;
  } else {
    body = `<path d="${d}" fill="${params.shape === 'line' ? 'none' : fill}"${strokeAttrs}${transform}/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">${defs}${body}</svg>`;
  return svgToPngBase64(svg, doc.width, doc.height);
}

export async function renderFrameLayer(doc: ImageDocument, params: FrameParams): Promise<string> {
  const shape: ShapeParams = {
    shape: params.shape,
    x: params.x,
    y: params.y,
    width: params.width,
    height: params.height,
    radius: params.radius,
  };
  const d = shapePathData(shape);
  if (!params.imagePngBase64) {
    // Empty frame: placeholder fill + diagonal cross (Photoshop frame look).
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">
      <path d="${d}" fill="rgb(220,220,220)" stroke="rgb(150,150,150)" stroke-width="2"/>
      <path d="M ${params.x} ${params.y} L ${params.x + params.width} ${params.y + params.height} M ${params.x + params.width} ${params.y} L ${params.x} ${params.y + params.height}" stroke="rgb(170,170,170)" stroke-width="2"/></svg>`;
    return svgToPngBase64(svg, doc.width, doc.height);
  }
  const image = Buffer.from(params.imagePngBase64, 'base64');
  const meta = await sharp(image).metadata();
  const iw = meta.width ?? params.width;
  const ih = meta.height ?? params.height;
  const scale =
    (params.scale ?? 1) *
    (params.fit === 'contain'
      ? Math.min(params.width / iw, params.height / ih)
      : params.fit === 'fill'
        ? 1
        : Math.max(params.width / iw, params.height / ih));
  const dw = params.fit === 'fill' ? params.width : Math.round(iw * scale);
  const dh = params.fit === 'fill' ? params.height : Math.round(ih * scale);
  const dx = Math.round(params.x + (params.width - dw) / 2 + (params.offsetX ?? 0));
  const dy = Math.round(params.y + (params.height - dh) / 2 + (params.offsetY ?? 0));
  const resized = await sharp(image).resize(Math.max(1, dw), Math.max(1, dh)).png().toBuffer();
  const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}"><path d="${d}" fill="white"/></svg>`;
  const mask = await sharp(Buffer.from(maskSvg)).png().toBuffer();
  const canvas = await sharp({
    create: {
      width: doc.width,
      height: doc.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: resized, left: dx, top: dy },
      { input: mask, blend: 'dest-in' },
    ])
    .png()
    .toBuffer();
  return canvas.toString('base64');
}

/** Stroke/fill a work path onto a fresh transparent layer PNG. */
export async function renderPathLayer(
  doc: ImageDocument,
  path: WorkPath,
  style: { stroke?: { color: Rgb; width: number } | undefined; fill?: Rgb | undefined },
): Promise<string> {
  const d = pathData(path.points, path.closed);
  const fill = style.fill ? css(style.fill) : 'none';
  const stroke = style.stroke
    ? ` stroke="${css(style.stroke.color)}" stroke-width="${style.stroke.width}" stroke-linejoin="round" stroke-linecap="round"`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}"><path d="${d}" fill="${fill}"${stroke}/></svg>`;
  return svgToPngBase64(svg, doc.width, doc.height);
}

/** Selection (rect/ellipse/polygon) → work path points. */
export function selectionToPath(doc: ImageDocument): WorkPath | null {
  const sel = doc.selection;
  if (!sel) return null;
  let points: PathPoint[];
  if (sel.kind === 'polygon' && sel.points?.length) {
    points = sel.points.map((p) => ({ x: p.x, y: p.y }));
  } else if (sel.kind === 'ellipse') {
    const cx = sel.x + sel.width / 2;
    const cy = sel.y + sel.height / 2;
    const rx = sel.width / 2;
    const ry = sel.height / 2;
    const k = 0.5523;
    points = [
      { x: cx + rx, y: cy, inX: cx + rx, inY: cy - k * ry, outX: cx + rx, outY: cy + k * ry },
      { x: cx, y: cy + ry, inX: cx + k * rx, inY: cy + ry, outX: cx - k * rx, outY: cy + ry },
      { x: cx - rx, y: cy, inX: cx - rx, inY: cy + k * ry, outX: cx - rx, outY: cy - k * ry },
      { x: cx, y: cy - ry, inX: cx - k * rx, inY: cy - ry, outX: cx + k * rx, outY: cy - ry },
    ];
  } else {
    points = [
      { x: sel.x, y: sel.y },
      { x: sel.x + sel.width, y: sel.y },
      { x: sel.x + sel.width, y: sel.y + sel.height },
      { x: sel.x, y: sel.y + sel.height },
    ];
  }
  return { id: crypto.randomUUID(), name: 'Work Path', points, closed: true };
}

export { listFonts, listGlyphs };
