import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import sharp from 'sharp';
import {
  depth16MasterTiff,
  encodedToolPixels,
  linearFromToolPixels,
  loadLayerPixels,
  masterFields,
  masterPixels,
  type PixelData,
  previewPngBase64,
  previewRgba,
  resampleFloatRgba,
} from '../image-depth';
import { applyFilterRaw } from '../image-filters';
import { floatTiff, floatTiffInfo } from '../image-hdr';
import type {
  AdjustmentParams,
  AdjustmentType,
  ImageDocument,
  ImageLayer,
  ImageSelection,
} from './part-01';
import { blankPng, newId } from './part-01';
import type { Raw } from './part-02';
import {
  applyAdjustmentPixel,
  blurredSilhouette,
  clamp255,
  compositeOver,
  rawPng,
} from './part-02';
import { addLayerMask } from './part-04';

/** Generated solid/gradient pixels of a fill layer (8-bit by definition). */
function fillPixels(layer: ImageLayer, width: number, height: number): Buffer {
  const fill = layer.fill;
  if (!fill) throw new Error('fillPixels needs a fill layer');
  const data = Buffer.alloc(width * height * 4);
  const angle = ((fill.angle ?? 0) * Math.PI) / 180;
  const dx = Math.cos(angle),
    dy = Math.sin(angle);
  const extent = Math.abs(width * dx) + Math.abs(height * dy) || 1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let color = fill.color;
      if (fill.type === 'gradient' && fill.colorB) {
        let t =
          fill.style === 'radial'
            ? Math.hypot(x - width / 2, y - height / 2) / (Math.max(width, height) / 2)
            : (x * dx + y * dy) / extent;
        t = Math.max(0, Math.min(1, fill.reverse ? 1 - t : t));
        color = {
          r: clamp255(fill.color.r + (fill.colorB.r - fill.color.r) * t),
          g: clamp255(fill.color.g + (fill.colorB.g - fill.color.g) * t),
          b: clamp255(fill.color.b + (fill.colorB.b - fill.color.b) * t),
        };
      }
      data[i] = color.r;
      data[i + 1] = color.g;
      data[i + 2] = color.b;
      data[i + 3] = 255;
    }
  return data;
}

/**
 * Smart-filter stack rendered on a layer's float master, in stack
 * order, in encoded float space unclamped — the same kernels and
 * opacity blending as the destructive path, so an HDR highlight
 * spreads its exact value into neighbours instead of the clamped
 * preview's 255. Channels the stack did not move keep their exact
 * master values. Null when the layer has no enabled stack or no
 * master (its 8-bit source renders through the preview path).
 */
function smartFilteredMasterRgba(
  layer: ImageLayer,
  width: number,
  height: number,
): Float32Array | null {
  const filters = (layer.smartFilters ?? []).filter((filter) => filter.enabled);
  if (filters.length === 0) return null;
  const master = masterPixels(layer);
  if (!master) return null;
  if (master.width !== width || master.height !== height)
    throw new Error(
      `Layer float master is ${master.width}x${master.height} but the document is ` +
        `${width}x${height} — refusing to render smart filters from a desynced layer.`,
    );
  const original = encodedToolPixels(master.rgba);
  let data = new Float32Array(original);
  for (const filter of filters)
    data = applyFilterRaw(data, width, height, filter.filter, filter.params, null, filter.opacity);
  const rgba = linearFromToolPixels(data);
  for (let at = 0; at < rgba.length; at++)
    if (data[at] === original[at]) rgba[at] = master.rgba[at] ?? 0;
  return rgba;
}

/**
 * Layers with their smart-filter stacks rendered into the layer
 * source, for the float compositor (merge, depth export): a master
 * layer's stack runs exact-float and the rendered master replaces
 * the source, an 8-bit layer's stack renders its preview (or fill)
 * pixels exactly as the 8-bit compositor does. The stack clears on
 * the rendered copy so nothing filters twice; the document's layers
 * keep their non-destructive stack. Hidden and adjustment layers
 * pass through — the compositors skip both stacks.
 */
export async function layersWithSmartFiltersRendered(
  layers: ImageLayer[],
  width: number,
  height: number,
): Promise<ImageLayer[]> {
  return Promise.all(
    layers.map(async (layer) => {
      const filters = (layer.smartFilters ?? []).filter((filter) => filter.enabled);
      if (filters.length === 0 || !layer.visible || layer.kind === 'adjustment') return layer;
      const masterRgba =
        layer.kind === 'fill' ? null : smartFilteredMasterRgba(layer, width, height);
      if (masterRgba)
        return omitUndefined({
          ...layer,
          smartFilters: undefined,
          pngBase64: await previewPngBase64(masterRgba, width, height),
          floatTiffBase64: floatTiff(width, height, masterRgba).toString('base64'),
        });
      let data =
        layer.kind === 'fill' && layer.fill
          ? fillPixels(layer, width, height)
          : (await rawPng(layer.pngBase64)).data;
      for (const filter of filters)
        data = applyFilterRaw(
          data,
          width,
          height,
          filter.filter,
          filter.params,
          null,
          filter.opacity,
        );
      return omitUndefined({
        ...layer,
        smartFilters: undefined,
        pngBase64: await pngOf(data, width, height),
        floatTiffBase64: undefined,
        floatMasterBitDepth: undefined,
      });
    }),
  );
}

export async function renderLayerWithStyles(
  doc: ImageDocument,
  layer: ImageLayer,
  clipAlpha?: Buffer,
): Promise<Raw> {
  const width = doc.width,
    height = doc.height;
  const out: Raw = { data: Buffer.alloc(width * height * 4), width, height };
  let pixels: Raw;
  // A master layer's smart stack renders exact-float, then clamps to
  // the preview composite — never filters the clamped preview cache.
  const masterRgba = layer.kind === 'fill' ? null : smartFilteredMasterRgba(layer, width, height);
  if (masterRgba) {
    pixels = { data: previewRgba(masterRgba), width, height };
  } else if (layer.kind === 'fill' && layer.fill) {
    pixels = { data: fillPixels(layer, width, height), width, height };
  } else {
    pixels = await rawPng(layer.pngBase64);
  }
  // Smart filters run on the layer pixels before mask/styles (slice 4).
  if (!masterRgba)
    for (const smartFilter of layer.smartFilters ?? []) {
      if (!smartFilter.enabled) continue;
      pixels = {
        ...pixels,
        data: applyFilterRaw(
          pixels.data,
          width,
          height,
          smartFilter.filter,
          smartFilter.params,
          null,
          smartFilter.opacity,
        ),
      };
    }
  // Mask multiplies layer alpha (styles follow masked alpha, Photoshop default).
  if (layer.maskPngBase64 && layer.maskEnabled !== false) {
    const mask = await rawPng(layer.maskPngBase64);
    for (let i = 0; i < pixels.data.length; i += 4)
      pixels.data[i + 3] = Math.round((pixels.data[i + 3]! * mask.data[i]!) / 255);
  }
  const alpha = Buffer.alloc(width * height);
  for (let p = 0; p < width * height; p++) alpha[p] = pixels.data[p * 4 + 3]!;
  const styles = layer.styles;
  const offset = (angleDeg: number, distance: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { dx: Math.round(Math.cos(rad) * distance), dy: Math.round(Math.sin(rad) * distance) };
  };
  if (styles?.dropShadow?.enabled) {
    const s = styles.dropShadow;
    const { dx, dy } = offset(s.angle, s.distance);
    compositeOver(
      out,
      await blurredSilhouette(alpha, width, height, s.color, dx, dy, s.size / 2, s.spread),
      'normal',
      s.opacity * layer.opacity,
      clipAlpha,
    );
  }
  if (styles?.outerGlow?.enabled) {
    const s = styles.outerGlow;
    compositeOver(
      out,
      await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2, s.spread),
      'screen',
      s.opacity * layer.opacity,
      clipAlpha,
    );
  }
  if (styles?.stroke?.enabled && styles.stroke.position !== 'inside') {
    const s = styles.stroke;
    const ring = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0, s.size);
    for (let p = 0; p < width * height; p++)
      if (s.position === 'outside')
        ring.data[p * 4 + 3] = Math.max(0, ring.data[p * 4 + 3]! - alpha[p]!);
    compositeOver(out, ring, 'normal', s.opacity * layer.opacity, clipAlpha);
  }
  // Layer pixels at fill opacity; styles above/below use full opacity.
  compositeOver(out, pixels, 'normal', layer.opacity * (layer.fillOpacity ?? 1), clipAlpha);
  if (styles?.colorOverlay?.enabled) {
    const s = styles.colorOverlay;
    const overlay = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0);
    compositeOver(out, overlay, s.blendMode ?? 'normal', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.gradientOverlay?.enabled) {
    const s = styles.gradientOverlay;
    const data = Buffer.alloc(width * height * 4);
    const angle = (s.angle * Math.PI) / 180;
    const extent = Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle)) || 1;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        let t =
          s.style === 'radial'
            ? Math.hypot(x - width / 2, y - height / 2) / (Math.max(width, height) / 2)
            : (x * Math.cos(angle) + y * Math.sin(angle)) / extent;
        t = Math.max(0, Math.min(1, s.reverse ? 1 - t : t));
        data[i] = clamp255(s.colorA.r + (s.colorB.r - s.colorA.r) * t);
        data[i + 1] = clamp255(s.colorA.g + (s.colorB.g - s.colorA.g) * t);
        data[i + 2] = clamp255(s.colorA.b + (s.colorB.b - s.colorA.b) * t);
        data[i + 3] = alpha[y * width + x]!;
      }
    compositeOver(out, { data, width, height }, 'normal', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.innerShadow?.enabled) {
    const s = styles.innerShadow;
    const { dx, dy } = offset(s.angle, s.distance);
    const shadow = await blurredSilhouette(alpha, width, height, s.color, dx, dy, s.size / 2);
    for (let p = 0; p < width * height; p++)
      shadow.data[p * 4 + 3] = Math.min(
        alpha[p]!,
        Math.max(0, alpha[p]! - shadow.data[p * 4 + 3]! + 0)
          ? alpha[p]! - Math.min(alpha[p]!, shadow.data[p * 4 + 3]!)
          : 0,
      );
    compositeOver(out, shadow, 'multiply', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.innerGlow?.enabled) {
    const s = styles.innerGlow;
    const glow = await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2);
    for (let p = 0; p < width * height; p++)
      glow.data[p * 4 + 3] = Math.max(0, alpha[p]! - glow.data[p * 4 + 3]!);
    compositeOver(out, glow, 'screen', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.satin?.enabled) {
    const s = styles.satin;
    const { dx, dy } = offset(s.angle, s.distance);
    const a1 = await blurredSilhouette(alpha, width, height, s.color, dx, dy, s.size / 2);
    const a2 = await blurredSilhouette(alpha, width, height, s.color, -dx, -dy, s.size / 2);
    for (let p = 0; p < width * height; p++) {
      const v = Math.abs(a1.data[p * 4 + 3]! - a2.data[p * 4 + 3]!);
      a1.data[p * 4 + 3] = Math.min(alpha[p]!, s.invert ? 255 - v : v);
    }
    compositeOver(out, a1, 'multiply', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.bevel?.enabled) {
    const s = styles.bevel;
    const { dx, dy } = offset(s.angle, Math.max(1, s.size / 2));
    const hi = await blurredSilhouette(
      alpha,
      width,
      height,
      { r: 255, g: 255, b: 255 },
      dx,
      dy,
      s.size / 2,
    );
    const lo = await blurredSilhouette(
      alpha,
      width,
      height,
      { r: 0, g: 0, b: 0 },
      -dx,
      -dy,
      s.size / 2,
    );
    for (let p = 0; p < width * height; p++) {
      hi.data[p * 4 + 3] = Math.max(0, alpha[p]! - hi.data[p * 4 + 3]!);
      lo.data[p * 4 + 3] = Math.max(0, alpha[p]! - lo.data[p * 4 + 3]!);
    }
    compositeOver(
      out,
      hi,
      'screen',
      s.highlightOpacity * layer.opacity * Math.min(1, s.depth),
      clipAlpha,
    );
    compositeOver(
      out,
      lo,
      'multiply',
      s.shadowOpacity * layer.opacity * Math.min(1, s.depth),
      clipAlpha,
    );
  }
  if (styles?.stroke?.enabled && styles.stroke.position === 'inside') {
    const s = styles.stroke;
    const inner = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0, 0);
    const shrunk = await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2);
    for (let p = 0; p < width * height; p++)
      inner.data[p * 4 + 3] = Math.max(0, alpha[p]! - shrunk.data[p * 4 + 3]!);
    compositeOver(out, inner, 'normal', s.opacity * layer.opacity, clipAlpha);
  }
  return out;
}

export async function compositeRaw(doc: ImageDocument): Promise<Raw> {
  const out: Raw = {
    data: Buffer.alloc(doc.width * doc.height * 4),
    width: doc.width,
    height: doc.height,
  };
  let clipBaseAlpha: Buffer | undefined;
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const clip = layer.clipped ? clipBaseAlpha : undefined;
    if (layer.kind === 'adjustment' && layer.adjustment) {
      let mask: Raw | undefined;
      if (layer.maskPngBase64 && layer.maskEnabled !== false)
        mask = await rawPng(layer.maskPngBase64);
      for (let p = 0, i = 0; i < out.data.length; i += 4, p++) {
        if (!out.data[i + 3]) continue;
        let a = layer.opacity;
        if (mask) a *= mask.data[i]! / 255;
        if (clip) a *= clip[p]! / 255;
        if (a <= 0) continue;
        const [r, g, b] = applyAdjustmentPixel(
          layer.adjustment.type,
          layer.adjustment.params,
          out.data[i]!,
          out.data[i + 1]!,
          out.data[i + 2]!,
        );
        out.data[i] = clamp255(out.data[i]! * (1 - a) + r * a);
        out.data[i + 1] = clamp255(out.data[i + 1]! * (1 - a) + g * a);
        out.data[i + 2] = clamp255(out.data[i + 2]! * (1 - a) + b * a);
      }
      continue;
    }
    const rendered = await renderLayerWithStyles(doc, layer, clip);
    compositeOver(out, rendered, layer.blendMode, 1);
    if (!layer.clipped) {
      // Nearest unclipped layer becomes the clipping base for layers above.
      const base = await rawPng(layer.pngBase64);
      clipBaseAlpha = Buffer.alloc(doc.width * doc.height);
      for (let p = 0; p < clipBaseAlpha.length; p++)
        clipBaseAlpha[p] = layer.kind === 'fill' ? 255 : base.data[p * 4 + 3]!;
      if (layer.maskPngBase64 && layer.maskEnabled !== false) {
        const mask = await rawPng(layer.maskPngBase64);
        for (let p = 0; p < clipBaseAlpha.length; p++)
          clipBaseAlpha[p] = Math.round((clipBaseAlpha[p]! * mask.data[p * 4]!) / 255);
      }
    }
  }
  return out;
}

/** Server composite/export of record (all blend modes, adjustment/fill
 * layers, clipping, styles, fill opacity). */
export async function exportPng(doc: ImageDocument): Promise<Buffer> {
  const raw = await compositeRaw(doc);
  return sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } })
    .png()
    .toBuffer();
}

export async function adjustmentLayer(
  doc: ImageDocument,
  type: AdjustmentType,
  params: AdjustmentParams,
): Promise<ImageLayer> {
  return omitUndefined({
    id: newId(),
    name: type.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    visible: true,
    opacity: 1,
    blendMode: 'normal' as const,
    kind: 'adjustment' as const,
    adjustment: { type, params },
    pngBase64: await blankPng(doc.width, doc.height),
    maskEnabled: true,
    maskPngBase64: (
      await addLayerMask(
        {
          id: '',
          name: '',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await blankPng(doc.width, doc.height),
        },
        { ...doc, selection: doc.selection ?? null },
        doc.selection ? 'selection' : 'reveal',
      )
    ).maskPngBase64,
  });
}
export async function fillLayerFromParams(
  doc: ImageDocument,
  fill: NonNullable<ImageLayer['fill']>,
): Promise<ImageLayer> {
  return omitUndefined({
    id: newId(),
    name: fill.type === 'solid' ? 'Color Fill' : 'Gradient Fill',
    visible: true,
    opacity: 1,
    blendMode: 'normal' as const,
    kind: 'fill' as const,
    fill,
    pngBase64: await blankPng(doc.width, doc.height),
    maskEnabled: true,
    maskPngBase64: (
      await addLayerMask(
        {
          id: '',
          name: '',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await blankPng(doc.width, doc.height),
        },
        doc,
        'reveal',
      )
    ).maskPngBase64,
  });
}
/** Free-transform layer content (translate/scale/rotate/flip) server-side. */
export async function transformLayer(
  layer: ImageLayer,
  doc: ImageDocument,
  t: {
    dx?: number | undefined;
    dy?: number | undefined;
    scaleX?: number | undefined;
    scaleY?: number | undefined;
    rotate?: number | undefined;
    flipH?: boolean;
    flipV?: boolean;
  },
): Promise<ImageLayer> {
  const apply = async (pngBase64: string) => {
    let img = sharp(Buffer.from(pngBase64, 'base64'));
    if (t.flipH) img = img.flop();
    if (t.flipV) img = img.flip();
    const sx = t.scaleX ?? 1,
      sy = t.scaleY ?? 1;
    const rad = ((t.rotate ?? 0) * Math.PI) / 180;
    const cos = Math.cos(rad),
      sin = Math.sin(rad);
    // Affine about centre, then translate: sharp affine maps output->input
    // via matrix + offset; use forward-equivalent inverse.
    const a = cos * sx,
      b = -sin * sy,
      c = sin * sx,
      d = cos * sy;
    const det = a * d - b * c || 1;
    const ia = d / det,
      ib = -b / det,
      ic = -c / det,
      idd = a / det;
    const cx = doc.width / 2,
      cy = doc.height / 2;
    const ox = cx - (ia * (cx - (t.dx ?? 0)) + ib * (cy - (t.dy ?? 0)));
    const oy = cy - (ic * (cx - (t.dx ?? 0)) + idd * (cy - (t.dy ?? 0)));
    const buf = await img
      .affine([ia, ib, ic, idd], { background: { r: 0, g: 0, b: 0, alpha: 0 }, idx: ox, idy: oy })
      .png()
      .toBuffer();
    // Affine may change canvas size; normalise back to document size.
    const meta = await sharp(buf).metadata();
    if (meta.width === doc.width && meta.height === doc.height) return buf.toString('base64');
    const canvas = sharp({
      create: {
        width: doc.width,
        height: doc.height,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    });
    const left = Math.round((doc.width - (meta.width ?? doc.width)) / 2);
    const top = Math.round((doc.height - (meta.height ?? doc.height)) / 2);
    const input = await sharp(buf)
      .extract({
        left: Math.max(0, -left),
        top: Math.max(0, -top),
        width: Math.min(meta.width ?? doc.width, doc.width - Math.max(0, left)),
        height: Math.min(meta.height ?? doc.height, doc.height - Math.max(0, top)),
      })
      .png()
      .toBuffer();
    return (
      await canvas
        .composite([{ input, left: Math.max(0, left), top: Math.max(0, top) }])
        .png()
        .toBuffer()
    ).toString('base64');
  };
  const maskPngBase64 = layer.maskPngBase64
    ? await apply(layer.maskPngBase64)
    : layer.maskPngBase64;
  const master = masterPixels(layer);
  if (!master)
    return omitUndefined({ ...layer, pngBase64: await apply(layer.pngBase64), maskPngBase64 });
  // Same affine as the preview path, sampled in linear float so HDR
  // values survive the transform; the preview regenerates from it.
  const sx = t.scaleX ?? 1,
    sy = t.scaleY ?? 1;
  const rad = ((t.rotate ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad),
    sin = Math.sin(rad);
  const a = cos * sx,
    b = -sin * sy,
    c = sin * sx,
    d = cos * sy;
  const det = a * d - b * c || 1;
  const cx = doc.width / 2,
    cy = doc.height / 2;
  const rgba = resampleFloatRgba(master, doc.width, doc.height, (x, y) => {
    let localX = x - cx - (t.dx ?? 0);
    let localY = y - cy - (t.dy ?? 0);
    const sourceX = cx + (d * localX - b * localY) / det;
    const sourceY = cy + (-c * localX + a * localY) / det;
    localX = t.flipH ? doc.width - 1 - sourceX : sourceX;
    localY = t.flipV ? doc.height - 1 - sourceY : sourceY;
    return [localX, localY];
  });
  return omitUndefined({
    ...layer,
    ...(await masterFields(rgba, doc.width, doc.height, layer.floatMasterBitDepth ?? 32)),
    maskPngBase64,
  });
}
export function convertToSmartObject(layer: ImageLayer): ImageLayer {
  return { ...layer, kind: 'smart', smartSourcePngBase64: layer.pngBase64, name: layer.name };
}
export function rasterizeLayer(layer: ImageLayer): ImageLayer {
  return omitUndefined({
    ...layer,
    kind: 'raster' as const,
    adjustment: undefined,
    fill: undefined,
    smartSourcePngBase64: undefined,
    smartFilters: undefined,
    styles: undefined,
    text: undefined,
    shape: undefined,
    frame: undefined,
  });
}

export async function importImage(name: string, buffer: Buffer): Promise<ImageDocument> {
  const meta = await sharp(buffer).metadata();
  const width = meta.width ?? 1,
    height = meta.height ?? 1;
  const png = await sharp(buffer).ensureAlpha().png().toBuffer();
  // A 32-bit float TIFF (the HDR decoder intermediate) opens as a
  // 32-bit document and a 16-bit PNG/TIFF as a 16-bit document: the
  // float master carries the full depth, the PNG above is its clamped
  // 8-bit preview cache.
  const float = floatTiffInfo(buffer);
  const isFloat = float?.bitsPerSample === 32 && float?.sampleFormat === 3;
  const depth16 = isFloat ? null : await depth16MasterTiff(buffer);
  const master = isFloat ? buffer : depth16;
  const masterBitDepth = isFloat ? (32 as const) : depth16 ? (16 as const) : undefined;
  return {
    id: newId(),
    name,
    width,
    height,
    updatedAt: new Date().toISOString(),
    ...(masterBitDepth ? { bitDepth: masterBitDepth } : {}),
    layers: [
      {
        id: newId(),
        name: 'Background',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        pngBase64: png.toString('base64'),
        ...(master
          ? { floatTiffBase64: master.toString('base64'), floatMasterBitDepth: masterBitDepth }
          : {}),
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
  if (sel.kind === 'mask') {
    if (!sel.maskAlphaBase64 || x < 0 || y < 0 || x >= sel.width || y >= sel.height)
      return sel.inverted ? 1 : 0;
    const alpha = Buffer.from(sel.maskAlphaBase64, 'base64');
    const v = (alpha[y * sel.width + x] ?? 0) / 255;
    return sel.inverted ? 1 - v : v;
  }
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

/** Per-pixel selection alpha mask for filter/retouch engines (slice 4). */
export function selectionMask(doc: ImageDocument): Float32Array | null {
  if (!doc.selection) return null;
  const mask = new Float32Array(doc.width * doc.height);
  for (let y = 0; y < doc.height; y++)
    for (let x = 0; x < doc.width; x++)
      mask[y * doc.width + x] = selectionAlpha(doc.selection, x, y);
  return mask;
}

export type Rgb = { r: number; g: number; b: number };
export async function rawOf(pngBase64: string) {
  return sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
}
export async function pngOf(data: Buffer, width: number, height: number) {
  return (
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
}
export function blendPixel(data: PixelData, i: number, color: Rgb, a: number) {
  const dstA = data[i + 3]! / 255,
    outA = a + dstA * (1 - a);
  if (outA <= 0) return;
  const quantize = data instanceof Float32Array ? (value: number) => value : Math.round;
  const mix = (src: number, dst: number) => quantize((src * a + dst * dstA * (1 - a)) / outA);
  data[i] = mix(color.r, data[i]!);
  data[i + 1] = mix(color.g, data[i + 1]!);
  data[i + 2] = mix(color.b, data[i + 2]!);
  data[i + 3] = quantize(outA * 255);
}

export async function fillLayer(
  layer: ImageLayer,
  doc: ImageDocument,
  color: Rgb,
  opacity: number,
): Promise<ImageLayer> {
  const pixels = await loadLayerPixels(layer);
  const { data } = pixels;
  for (let y = 0; y < pixels.height; y++)
    for (let x = 0; x < pixels.width; x++)
      blendPixel(
        data,
        (y * pixels.width + x) * 4,
        color,
        opacity * selectionAlpha(doc.selection, x, y),
      );
  return { ...layer, ...(await pixels.commit(data)) };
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
  const pixels = await loadLayerPixels(layer);
  const { data } = pixels;
  const dx = g.to.x - g.from.x,
    dy = g.to.y - g.from.y;
  const len2 = dx * dx + dy * dy || 1;
  for (let y = 0; y < pixels.height; y++)
    for (let x = 0; x < pixels.width; x++) {
      let t =
        g.style === 'radial'
          ? Math.hypot(x - g.from.x, y - g.from.y) / Math.sqrt(len2)
          : ((x - g.from.x) * dx + (y - g.from.y) * dy) / len2;
      t = Math.max(0, Math.min(1, g.reverse ? 1 - t : t));
      const channel = (from: number, to: number) => {
        const value = from + (to - from) * t;
        return pixels.float ? value : Math.round(value);
      };
      const color = {
        r: channel(g.colorA.r, g.colorB.r),
        g: channel(g.colorA.g, g.colorB.g),
        b: channel(g.colorA.b, g.colorB.b),
      };
      blendPixel(
        data,
        (y * pixels.width + x) * 4,
        color,
        g.opacity * selectionAlpha(doc.selection, x, y),
      );
    }
  return { ...layer, ...(await pixels.commit(data)) };
}
