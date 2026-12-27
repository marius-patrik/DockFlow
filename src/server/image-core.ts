import { initializeCanvas, type Layer as PsdLayer, readPsd, writePsdBuffer } from 'ag-psd';
import sharp from 'sharp';

/** Photoshop slice 1 core: document model, brush engine, PSD, sharp ops.
 * Layers are full-canvas RGBA PNGs in slice 1; tile store replaces the
 * backing store behind this contract (docs/plans/photoshop-editor.md). */
// ag-psd needs an ImageData factory outside the browser; pixels only.
initializeCanvas(
  () => {
    throw new Error('canvas unavailable server-side');
  },
  (width, height) =>
    ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
      colorSpace: 'srgb',
    }) as ImageData,
);
export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten';
export interface ImageLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  pngBase64: string;
  maskPngBase64?: string | null;
  maskEnabled?: boolean;
}
export interface ImageSelection {
  kind: 'rect' | 'ellipse' | 'polygon';
  x: number;
  y: number;
  width: number;
  height: number;
  points?: { x: number; y: number }[];
  inverted?: boolean;
  feather?: number;
}
export interface ImageDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  layers: ImageLayer[];
  updatedAt: string;
  resolution?: number;
  selection?: ImageSelection | null;
}
export const newId = () => crypto.randomUUID();
const blankPng = async (w: number, h: number, rgba = { r: 0, g: 0, b: 0, alpha: 0 }) =>
  (
    await sharp({ create: { width: w, height: h, channels: 4, background: rgba } })
      .png()
      .toBuffer()
  ).toString('base64');

export async function createDocument(
  name: string,
  width: number,
  height: number,
  options: {
    background?: 'white' | 'black' | 'transparent' | 'color';
    backgroundColor?: { r: number; g: number; b: number };
    resolution?: number;
  } = {},
): Promise<ImageDocument> {
  const bg =
    options.background === 'transparent'
      ? { r: 0, g: 0, b: 0, alpha: 0 }
      : options.background === 'black'
        ? { r: 0, g: 0, b: 0, alpha: 1 }
        : options.background === 'color' && options.backgroundColor
          ? { ...options.backgroundColor, alpha: 1 }
          : { r: 255, g: 255, b: 255, alpha: 1 };
  return {
    id: newId(),
    name,
    width,
    height,
    resolution: options.resolution ?? 72,
    selection: null,
    updatedAt: new Date().toISOString(),
    layers: [
      {
        id: newId(),
        name: 'Background',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        pngBase64: await blankPng(width, height, bg),
      },
      {
        id: newId(),
        name: 'Layer 1',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        pngBase64: await blankPng(width, height),
      },
    ],
  };
}
export async function blankLayer(doc: ImageDocument, name: string): Promise<ImageLayer> {
  return {
    id: newId(),
    name,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    pngBase64: await blankPng(doc.width, doc.height),
  };
}

/** Custom brush engine: round soft/hard dabs along stroke samples, alpha-over or erase. */
export async function applyBrushStroke(
  layer: ImageLayer,
  doc: ImageDocument,
  stroke: {
    points: { x: number; y: number }[];
    size: number;
    hardness: number;
    color: { r: number; g: number; b: number };
    opacity: number;
    erase?: boolean;
    target?: 'layer' | 'mask';
  },
): Promise<ImageLayer> {
  const paintingMask = stroke.target === 'mask' && !!layer.maskPngBase64;
  const { data, info } = await sharp(
    Buffer.from(paintingMask ? layer.maskPngBase64! : layer.pngBase64, 'base64'),
  )
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const radius = Math.max(0.5, stroke.size / 2);
  const dab = (cx: number, cy: number) => {
    const x0 = Math.max(0, Math.floor(cx - radius)),
      x1 = Math.min(info.width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius)),
      y1 = Math.min(info.height - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d > 1) continue;
        const falloff =
          d <= stroke.hardness
            ? 1
            : 1 - (d - stroke.hardness) / Math.max(0.01, 1 - stroke.hardness);
        const a = falloff * stroke.opacity * selectionAlpha(doc.selection, x, y);
        const i = (y * info.width + x) * 4;
        if (paintingMask) {
          const value = stroke.erase
            ? 0
            : Math.round(0.299 * stroke.color.r + 0.587 * stroke.color.g + 0.114 * stroke.color.b);
          for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c]! * (1 - a) + value * a);
          data[i + 3] = 255;
          continue;
        }
        if (stroke.erase) {
          data[i + 3] = Math.round(data[i + 3]! * (1 - a));
          continue;
        }
        const dstA = data[i + 3]! / 255,
          outA = a + dstA * (1 - a);
        if (outA <= 0) continue;
        const mix = (src: number, dst: number) =>
          Math.round((src * a + dst * dstA * (1 - a)) / outA);
        data[i] = mix(stroke.color.r, data[i]!);
        data[i + 1] = mix(stroke.color.g, data[i + 1]!);
        data[i + 2] = mix(stroke.color.b, data[i + 2]!);
        data[i + 3] = Math.round(outA * 255);
      }
  };
  let prev = stroke.points[0];
  if (prev) dab(prev.x, prev.y);
  for (const p of stroke.points.slice(1)) {
    const dist = Math.hypot(p.x - prev!.x, p.y - prev!.y);
    const steps = Math.max(1, Math.floor(dist / Math.max(1, radius * 0.25)));
    for (let s = 1; s <= steps; s++)
      dab(prev!.x + ((p.x - prev!.x) * s) / steps, prev!.y + ((p.y - prev!.y) * s) / steps);
    prev = p;
  }
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer();
  return paintingMask
    ? { ...layer, maskPngBase64: png.toString('base64') }
    : { ...layer, pngBase64: png.toString('base64') };
}

const BLENDS: BlendMode[] = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'];
const toBlend = (m?: string): BlendMode =>
  BLENDS.includes(m as BlendMode) ? (m as BlendMode) : 'normal';

export async function openPsd(name: string, buffer: Buffer): Promise<ImageDocument> {
  const psd = readPsd(buffer, { skipThumbnail: true, useImageData: true });
  const layers: ImageLayer[] = [];
  const walk = async (children: PsdLayer[] | undefined) => {
    for (const child of children ?? []) {
      if (child.children) {
        await walk(child.children);
        continue;
      }
      const canvas = sharp({
        create: {
          width: psd.width,
          height: psd.height,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      });
      let pngBase64: string;
      if (child.imageData) {
        const layerPng = await sharp(
          Buffer.from(
            child.imageData.data.buffer,
            child.imageData.data.byteOffset,
            child.imageData.data.byteLength,
          ),
          { raw: { width: child.imageData.width, height: child.imageData.height, channels: 4 } },
        )
          .png()
          .toBuffer();
        pngBase64 = (
          await canvas
            .composite([{ input: layerPng, left: child.left ?? 0, top: child.top ?? 0 }])
            .png()
            .toBuffer()
        ).toString('base64');
      } else pngBase64 = (await canvas.png().toBuffer()).toString('base64');
      layers.push({
        id: newId(),
        name: child.name ?? 'Layer',
        visible: !child.hidden,
        opacity: child.opacity ?? 1,
        blendMode: toBlend(child.blendMode),
        pngBase64,
      });
    }
  };
  await walk(psd.children);
  if (!layers.length && psd.imageData) {
    const png = await sharp(
      Buffer.from(
        psd.imageData.data.buffer,
        psd.imageData.data.byteOffset,
        psd.imageData.data.byteLength,
      ),
      { raw: { width: psd.imageData.width, height: psd.imageData.height, channels: 4 } },
    )
      .png()
      .toBuffer();
    layers.push({
      id: newId(),
      name: 'Background',
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      pngBase64: png.toString('base64'),
    });
  }
  return {
    id: newId(),
    name,
    width: psd.width,
    height: psd.height,
    layers,
    updatedAt: new Date().toISOString(),
  };
}

export async function savePsd(doc: ImageDocument): Promise<Buffer> {
  const children: PsdLayer[] = [];
  for (const layer of doc.layers) {
    const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    children.push({
      name: layer.name,
      hidden: !layer.visible,
      opacity: layer.opacity,
      blendMode: layer.blendMode,
      left: 0,
      top: 0,
      right: info.width,
      bottom: info.height,
      imageData: { width: info.width, height: info.height, data: new Uint8ClampedArray(data) },
    });
  }
  const composite = await exportPng(doc);
  const { data, info } = await sharp(composite)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return writePsdBuffer({
    width: doc.width,
    height: doc.height,
    children,
    imageData: { width: info.width, height: info.height, data: new Uint8ClampedArray(data) },
  });
}

/** Sharp server composite/export (blend modes map to libvips blends). */
export async function exportPng(doc: ImageDocument): Promise<Buffer> {
  const visible = doc.layers.filter((l) => l.visible);
  const base = sharp({
    create: {
      width: doc.width,
      height: doc.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  });
  const inputs = await Promise.all(
    visible.map(async (l) => {
      let input = Buffer.from(l.pngBase64, 'base64');
      if (l.maskPngBase64 && l.maskEnabled !== false) {
        const layerRaw = await sharp(input)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const maskRaw = await sharp(Buffer.from(l.maskPngBase64, 'base64'))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        for (let i = 0; i < layerRaw.data.length; i += 4)
          layerRaw.data[i + 3] = Math.round((layerRaw.data[i + 3]! * maskRaw.data[i]!) / 255);
        input = await sharp(layerRaw.data, {
          raw: { width: layerRaw.info.width, height: layerRaw.info.height, channels: 4 },
        })
          .png()
          .toBuffer();
      }
      if (l.opacity < 1) {
        const { data, info } = await sharp(input)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        for (let i = 3; i < data.length; i += 4) data[i] = Math.round(data[i]! * l.opacity);
        input = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
          .png()
          .toBuffer();
      }
      return { input, blend: l.blendMode === 'normal' ? ('over' as const) : l.blendMode };
    }),
  );
  return base.composite(inputs).png().toBuffer();
}

export async function importImage(name: string, buffer: Buffer): Promise<ImageDocument> {
  const meta = await sharp(buffer).metadata();
  const width = meta.width ?? 1,
    height = meta.height ?? 1;
  const png = await sharp(buffer).ensureAlpha().png().toBuffer();
  return {
    id: newId(),
    name,
    width,
    height,
    updatedAt: new Date().toISOString(),
    layers: [
      {
        id: newId(),
        name: 'Background',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        pngBase64: png.toString('base64'),
      },
      {
        id: newId(),
        name: 'Layer 1',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        pngBase64: await blankPng(width, height),
      },
    ],
  };
}

/** Slice 2: selections, masks, fill/gradient, eyedropper, geometry,
 * adjustments, layer ops, multi-format export. All server-side. */
export function selectionAlpha(
  sel: ImageSelection | null | undefined,
  x: number,
  y: number,
): number {
  if (!sel) return 1;
  let inside: boolean;
  let dist = Number.POSITIVE_INFINITY;
  if (sel.kind === 'rect') {
    inside = x >= sel.x && x < sel.x + sel.width && y >= sel.y && y < sel.y + sel.height;
    dist = Math.min(x - sel.x, sel.x + sel.width - x, y - sel.y, sel.y + sel.height - y);
  } else if (sel.kind === 'ellipse') {
    const rx = sel.width / 2,
      ry = sel.height / 2;
    const nx = rx ? (x - sel.x - rx) / rx : 0,
      ny = ry ? (y - sel.y - ry) / ry : 0;
    const d = Math.hypot(nx, ny);
    inside = d <= 1;
    dist = (1 - d) * Math.min(rx, ry);
  } else {
    const pts = sel.points ?? [];
    inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i]!,
        b = pts[j]!;
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x)
        inside = !inside;
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const t =
        dx || dy
          ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)))
          : 0;
      dist = Math.min(dist, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)));
    }
    if (!inside) dist = -dist;
  }
  let alpha = inside ? 1 : 0;
  const feather = sel.feather ?? 0;
  if (feather > 0 && Number.isFinite(dist)) alpha = Math.max(0, Math.min(1, 0.5 + dist / feather));
  return sel.inverted ? 1 - alpha : alpha;
}

type Rgb = { r: number; g: number; b: number };
async function rawOf(pngBase64: string) {
  return sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
}
async function pngOf(data: Buffer, width: number, height: number) {
  return (
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
}
function blendPixel(data: Buffer, i: number, color: Rgb, a: number) {
  const dstA = data[i + 3]! / 255,
    outA = a + dstA * (1 - a);
  if (outA <= 0) return;
  const mix = (src: number, dst: number) => Math.round((src * a + dst * dstA * (1 - a)) / outA);
  data[i] = mix(color.r, data[i]!);
  data[i + 1] = mix(color.g, data[i + 1]!);
  data[i + 2] = mix(color.b, data[i + 2]!);
  data[i + 3] = Math.round(outA * 255);
}

export async function fillLayer(
  layer: ImageLayer,
  doc: ImageDocument,
  color: Rgb,
  opacity: number,
): Promise<ImageLayer> {
  const { data, info } = await rawOf(layer.pngBase64);
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      blendPixel(
        data,
        (y * info.width + x) * 4,
        color,
        opacity * selectionAlpha(doc.selection, x, y),
      );
  return { ...layer, pngBase64: await pngOf(data, info.width, info.height) };
}

export async function gradientFill(
  layer: ImageLayer,
  doc: ImageDocument,
  g: {
    from: { x: number; y: number };
    to: { x: number; y: number };
    colorA: Rgb;
    colorB: Rgb;
    style: 'linear' | 'radial';
    opacity: number;
    reverse?: boolean;
  },
): Promise<ImageLayer> {
  const { data, info } = await rawOf(layer.pngBase64);
  const dx = g.to.x - g.from.x,
    dy = g.to.y - g.from.y;
  const len2 = dx * dx + dy * dy || 1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      let t =
        g.style === 'radial'
          ? Math.hypot(x - g.from.x, y - g.from.y) / Math.sqrt(len2)
          : ((x - g.from.x) * dx + (y - g.from.y) * dy) / len2;
      t = Math.max(0, Math.min(1, g.reverse ? 1 - t : t));
      const color = {
        r: Math.round(g.colorA.r + (g.colorB.r - g.colorA.r) * t),
        g: Math.round(g.colorA.g + (g.colorB.g - g.colorA.g) * t),
        b: Math.round(g.colorA.b + (g.colorB.b - g.colorA.b) * t),
      };
      blendPixel(
        data,
        (y * info.width + x) * 4,
        color,
        g.opacity * selectionAlpha(doc.selection, x, y),
      );
    }
  return { ...layer, pngBase64: await pngOf(data, info.width, info.height) };
}

export async function sampleColor(
  doc: ImageDocument,
  x: number,
  y: number,
  size: number,
  layerId?: string,
): Promise<Rgb & { a: number; hex: string }> {
  const source = layerId
    ? Buffer.from(doc.layers.find((l) => l.id === layerId)?.pngBase64 ?? '', 'base64')
    : await exportPng(doc);
  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const half = Math.floor(size / 2);
  let r = 0,
    g = 0,
    b = 0,
    a = 0,
    n = 0;
  for (
    let yy = Math.max(0, Math.round(y) - half);
    yy <= Math.min(info.height - 1, Math.round(y) + half);
    yy++
  )
    for (
      let xx = Math.max(0, Math.round(x) - half);
      xx <= Math.min(info.width - 1, Math.round(x) + half);
      xx++
    ) {
      const i = (yy * info.width + xx) * 4;
      r += data[i]!;
      g += data[i + 1]!;
      b += data[i + 2]!;
      a += data[i + 3]!;
      n++;
    }
  const avg = (v: number) => (n ? Math.round(v / n) : 0);
  const out = { r: avg(r), g: avg(g), b: avg(b), a: avg(a) };
  return {
    ...out,
    hex: `#${[out.r, out.g, out.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`,
  };
}

export async function addLayerMask(
  layer: ImageLayer,
  doc: ImageDocument,
  mode: 'reveal' | 'hide' | 'selection',
): Promise<ImageLayer> {
  const data = Buffer.alloc(doc.width * doc.height * 4);
  for (let y = 0; y < doc.height; y++)
    for (let x = 0; x < doc.width; x++) {
      const i = (y * doc.width + x) * 4;
      const v =
        mode === 'reveal'
          ? 255
          : mode === 'hide'
            ? 0
            : Math.round(selectionAlpha(doc.selection, x, y) * 255);
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  return { ...layer, maskEnabled: true, maskPngBase64: await pngOf(data, doc.width, doc.height) };
}
export async function applyLayerMask(layer: ImageLayer): Promise<ImageLayer> {
  if (!layer.maskPngBase64) return layer;
  const { data, info } = await rawOf(layer.pngBase64);
  const mask = await rawOf(layer.maskPngBase64);
  for (let i = 0; i < data.length; i += 4)
    data[i + 3] = Math.round((data[i + 3]! * mask.data[i]!) / 255);
  return { ...layer, maskPngBase64: null, pngBase64: await pngOf(data, info.width, info.height) };
}
export async function invertLayerMask(layer: ImageLayer): Promise<ImageLayer> {
  if (!layer.maskPngBase64) return layer;
  const { data, info } = await rawOf(layer.maskPngBase64);
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++) data[i + c] = 255 - data[i + c]!;
  return { ...layer, maskPngBase64: await pngOf(data, info.width, info.height) };
}

export function duplicateLayer(layer: ImageLayer): ImageLayer {
  return { ...layer, id: newId(), name: `${layer.name} copy` };
}
export async function mergeLayers(
  doc: ImageDocument,
  layers: ImageLayer[],
  name: string,
): Promise<ImageLayer> {
  const png = await exportPng({ ...doc, layers });
  return {
    id: newId(),
    name,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    pngBase64: png.toString('base64'),
  };
}

type SharpInstance = ReturnType<typeof sharp>;

async function transformLayerPng(
  pngBase64: string,
  fn: (s: SharpInstance) => SharpInstance,
): Promise<string> {
  return (
    await fn(sharp(Buffer.from(pngBase64, 'base64')))
      .png()
      .toBuffer()
  ).toString('base64');
}
async function mapLayers(
  doc: ImageDocument,
  fn: (s: SharpInstance) => SharpInstance,
  width: number,
  height: number,
): Promise<ImageDocument> {
  const layers = await Promise.all(
    doc.layers.map(async (l) => ({
      ...l,
      pngBase64: await transformLayerPng(l.pngBase64, fn),
      maskPngBase64: l.maskPngBase64
        ? await transformLayerPng(l.maskPngBase64, fn)
        : l.maskPngBase64,
    })),
  );
  return { ...doc, width, height, layers, selection: null };
}
export async function cropDocument(
  doc: ImageDocument,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<ImageDocument> {
  const left = Math.max(0, Math.min(doc.width - 1, Math.round(x)));
  const top = Math.max(0, Math.min(doc.height - 1, Math.round(y)));
  const w = Math.max(1, Math.min(doc.width - left, Math.round(width)));
  const h = Math.max(1, Math.min(doc.height - top, Math.round(height)));
  return mapLayers(doc, (s) => s.extract({ left, top, width: w, height: h }), w, h);
}
export async function resizeImage(
  doc: ImageDocument,
  width: number,
  height: number,
): Promise<ImageDocument> {
  return mapLayers(doc, (s) => s.resize(width, height, { fit: 'fill' }), width, height);
}
export async function resizeCanvas(
  doc: ImageDocument,
  width: number,
  height: number,
  anchor: 'nw' | 'n' | 'ne' | 'w' | 'center' | 'e' | 'sw' | 's' | 'se' = 'center',
): Promise<ImageDocument> {
  const dx = anchor.includes('w')
    ? 0
    : anchor.includes('e')
      ? width - doc.width
      : Math.round((width - doc.width) / 2);
  const dy = anchor.startsWith('n')
    ? 0
    : anchor.startsWith('s')
      ? height - doc.height
      : Math.round((height - doc.height) / 2);
  const layers = await Promise.all(
    doc.layers.map(async (l) => {
      const place = async (pngBase64: string) => {
        const canvas = sharp({
          create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
        });
        const input = await sharp(Buffer.from(pngBase64, 'base64'))
          .extract({
            left: Math.max(0, -dx),
            top: Math.max(0, -dy),
            width: Math.min(doc.width, width - Math.max(0, dx), doc.width - Math.max(0, -dx)),
            height: Math.min(doc.height, height - Math.max(0, dy), doc.height - Math.max(0, -dy)),
          })
          .png()
          .toBuffer();
        return (
          await canvas
            .composite([{ input, left: Math.max(0, dx), top: Math.max(0, dy) }])
            .png()
            .toBuffer()
        ).toString('base64');
      };
      return {
        ...l,
        pngBase64: await place(l.pngBase64),
        maskPngBase64: l.maskPngBase64 ? await place(l.maskPngBase64) : l.maskPngBase64,
      };
    }),
  );
  return { ...doc, width, height, layers, selection: null };
}
export async function rotateDocument(
  doc: ImageDocument,
  op: 'cw' | 'ccw' | '180' | 'flipH' | 'flipV',
): Promise<ImageDocument> {
  const swap = op === 'cw' || op === 'ccw';
  return mapLayers(
    doc,
    (s) =>
      op === 'cw'
        ? s.rotate(90)
        : op === 'ccw'
          ? s.rotate(-90)
          : op === '180'
            ? s.rotate(180)
            : op === 'flipH'
              ? s.flop()
              : s.flip(),
    swap ? doc.height : doc.width,
    swap ? doc.width : doc.height,
  );
}
export async function trimDocument(doc: ImageDocument): Promise<ImageDocument> {
  const composite = await exportPng(doc);
  const { data, info } = await sharp(composite)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let minX = info.width,
    minY = info.height,
    maxX = -1,
    maxY = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3]! > 0) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
  if (maxX < 0) return doc;
  return cropDocument(doc, minX, minY, maxX - minX + 1, maxY - minY + 1);
}

export async function adjustLayer(
  layer: ImageLayer,
  doc: ImageDocument,
  adj: {
    brightness?: number;
    contrast?: number;
    saturation?: number;
    hue?: number;
    invert?: boolean;
    grayscale?: boolean;
  },
): Promise<ImageLayer> {
  const { data, info } = await rawOf(layer.pngBase64);
  const brightness = adj.brightness ?? 0,
    contrast = adj.contrast ?? 0,
    saturation = adj.saturation ?? 0,
    hue = ((adj.hue ?? 0) * Math.PI) / 180;
  const factor = (259 * (contrast * 255 + 255)) / (255 * (259 - contrast * 255));
  const cos = Math.cos(hue),
    sin = Math.sin(hue);
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 4;
      const a = selectionAlpha(doc.selection, x, y);
      if (!a) continue;
      let r = data[i]!,
        g = data[i + 1]!,
        b = data[i + 2]!;
      if (adj.invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      if (adj.grayscale) r = g = b = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * (1 + saturation);
      g = gray + (g - gray) * (1 + saturation);
      b = gray + (b - gray) * (1 + saturation);
      if (hue) {
        const nr =
          r * (0.299 + 0.701 * cos + 0.168 * sin) +
          g * (0.587 - 0.587 * cos + 0.33 * sin) +
          b * (0.114 - 0.114 * cos - 0.5 * sin);
        const ng =
          r * (0.299 - 0.299 * cos - 0.328 * sin) +
          g * (0.587 + 0.413 * cos + 0.035 * sin) +
          b * (0.114 - 0.114 * cos + 0.292 * sin);
        const nb =
          r * (0.299 - 0.3 * cos + 1.25 * sin) +
          g * (0.587 - 0.588 * cos - 1.05 * sin) +
          b * (0.114 + 0.886 * cos - 0.203 * sin);
        r = nr;
        g = ng;
        b = nb;
      }
      const apply = (v: number, orig: number) => {
        const adjusted = factor * (v + brightness * 255 - 128) + 128;
        return Math.max(0, Math.min(255, Math.round(orig * (1 - a) + adjusted * a)));
      };
      data[i] = apply(r, data[i]!);
      data[i + 1] = apply(g, data[i + 1]!);
      data[i + 2] = apply(b, data[i + 2]!);
    }
  return { ...layer, pngBase64: await pngOf(data, info.width, info.height) };
}

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'tiff' | 'gif' | 'avif';
export async function exportImage(
  doc: ImageDocument,
  format: ExportFormat,
  quality = 90,
  scale = 1,
): Promise<Buffer> {
  let pipeline = sharp(await exportPng(doc));
  if (scale !== 1)
    pipeline = pipeline.resize(
      Math.max(1, Math.round(doc.width * scale)),
      Math.max(1, Math.round(doc.height * scale)),
    );
  if (format === 'jpeg')
    return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer();
  if (format === 'webp') return pipeline.webp({ quality }).toBuffer();
  if (format === 'tiff') return pipeline.tiff({ quality }).toBuffer();
  if (format === 'gif') return pipeline.gif().toBuffer();
  if (format === 'avif') return pipeline.avif({ quality }).toBuffer();
  return pipeline.png().toBuffer();
}
