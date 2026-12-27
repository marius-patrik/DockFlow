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
}
export interface ImageDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  layers: ImageLayer[];
  updatedAt: string;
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
): Promise<ImageDocument> {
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
        pngBase64: await blankPng(width, height, { r: 255, g: 255, b: 255, alpha: 1 }),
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
  },
): Promise<ImageLayer> {
  const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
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
        const a = falloff * stroke.opacity;
        const i = (y * info.width + x) * 4;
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
  void doc;
  return { ...layer, pngBase64: png.toString('base64') };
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
