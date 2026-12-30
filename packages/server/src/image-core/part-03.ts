import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import {
  detectFormat,
  formatByExtension,
} from '@dockflow/plugin-image/functions/image-access-formats';
import sharp from 'sharp';
import { decodeExrToFloatTiff, decodeExternalImage, needsExternalDecoder } from '../image-decoders';
import {
  depth16MasterTiff,
  encodedToolPixels,
  floatMasterFromTiff,
  linearFromToolPixels,
  linearToSrgbEncoded,
  loadLayerPixels,
  masterFields,
  masterPixels,
  type PixelData,
  previewPngBase64,
  previewRgba,
  resampleFloatRgba,
} from '../image-depth';
import { decodeRadianceHdr } from '../image-exr-hdr';
import { applyFilterRaw } from '../image-filters';
import { floatTiff, floatTiffInfo, floatTiffPixels, srgbToLinear } from '../image-hdr';
import { decodeLegacyFormat, isLegacyFormat } from '../image-legacy-formats';
import type {
  AdjustmentParams,
  AdjustmentType,
  BlendMode,
  ImageDocument,
  ImageLayer,
  ImageSelection,
} from './part-01';
import { blankPng, newId } from './part-01';
import type { Raw } from './part-02';
import {
  adjustmentSpatialRadius,
  applyAdjustmentPixel,
  blendPixelMode,
  blurredLuminance,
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
  let data: Float32Array = new Float32Array(original);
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

/**
 * One rendered piece of a layer, in paint order: a style silhouette
 * or overlay (`raw`, 8-bit by definition — its colour is a style
 * parameter and its alpha derives from the masked layer alpha), or
 * the layer pixels themselves (`raw: null`). Both compositors walk
 * the same sequence: the preview composites the pieces in 8-bit,
 * the float compositor linearises them and composites the layer
 * source from its float master, so styles, fill opacity and paint
 * order cannot drift between preview and float export.
 */
interface LayerStyleElement {
  raw: Raw | null;
  mode: BlendMode;
  alphaScale: number;
}

async function layerStyleElements(
  layer: ImageLayer,
  alpha: Buffer,
  width: number,
  height: number,
): Promise<LayerStyleElement[]> {
  const elements: LayerStyleElement[] = [];
  const styles = layer.styles;
  const offset = (angleDeg: number, distance: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { dx: Math.round(Math.cos(rad) * distance), dy: Math.round(Math.sin(rad) * distance) };
  };
  if (styles?.dropShadow?.enabled) {
    const s = styles.dropShadow;
    const { dx, dy } = offset(s.angle, s.distance);
    elements.push({
      raw: await blurredSilhouette(alpha, width, height, s.color, dx, dy, s.size / 2, s.spread),
      mode: 'normal',
      alphaScale: s.opacity * layer.opacity,
    });
  }
  if (styles?.outerGlow?.enabled) {
    const s = styles.outerGlow;
    elements.push({
      raw: await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2, s.spread),
      mode: 'screen',
      alphaScale: s.opacity * layer.opacity,
    });
  }
  if (styles?.stroke?.enabled && styles.stroke.position !== 'inside') {
    const s = styles.stroke;
    const ring = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0, s.size);
    for (let p = 0; p < width * height; p++)
      if (s.position === 'outside')
        ring.data[p * 4 + 3] = Math.max(0, ring.data[p * 4 + 3]! - alpha[p]!);
    elements.push({ raw: ring, mode: 'normal', alphaScale: s.opacity * layer.opacity });
  }
  // Layer pixels at fill opacity; styles above/below use full opacity.
  elements.push({
    raw: null,
    mode: 'normal',
    alphaScale: layer.opacity * (layer.fillOpacity ?? 1),
  });
  if (styles?.colorOverlay?.enabled) {
    const s = styles.colorOverlay;
    const overlay = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0);
    elements.push({
      raw: overlay,
      mode: s.blendMode ?? 'normal',
      alphaScale: s.opacity * layer.opacity,
    });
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
    elements.push({
      raw: { data, width, height },
      mode: 'normal',
      alphaScale: s.opacity * layer.opacity,
    });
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
    elements.push({ raw: shadow, mode: 'multiply', alphaScale: s.opacity * layer.opacity });
  }
  if (styles?.innerGlow?.enabled) {
    const s = styles.innerGlow;
    const glow = await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2);
    for (let p = 0; p < width * height; p++)
      glow.data[p * 4 + 3] = Math.max(0, alpha[p]! - glow.data[p * 4 + 3]!);
    elements.push({ raw: glow, mode: 'screen', alphaScale: s.opacity * layer.opacity });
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
    elements.push({ raw: a1, mode: 'multiply', alphaScale: s.opacity * layer.opacity });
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
    elements.push({
      raw: hi,
      mode: 'screen',
      alphaScale: s.highlightOpacity * layer.opacity * Math.min(1, s.depth),
    });
    elements.push({
      raw: lo,
      mode: 'multiply',
      alphaScale: s.shadowOpacity * layer.opacity * Math.min(1, s.depth),
    });
  }
  if (styles?.stroke?.enabled && styles.stroke.position === 'inside') {
    const s = styles.stroke;
    const inner = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0, 0);
    const shrunk = await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2);
    for (let p = 0; p < width * height; p++)
      inner.data[p * 4 + 3] = Math.max(0, alpha[p]! - shrunk.data[p * 4 + 3]!);
    elements.push({ raw: inner, mode: 'normal', alphaScale: s.opacity * layer.opacity });
  }
  return elements;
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
  for (const element of await layerStyleElements(layer, alpha, width, height))
    compositeOver(out, element.raw ?? pixels, element.mode, element.alphaScale, clipAlpha);
  return out;
}

/** 8-bit raw pixels as linear float RGBA (style pieces, previews). */
function linearRgbaOfRaw(raw: Raw): Float32Array {
  const rgba = new Float32Array(raw.width * raw.height * 4);
  for (let at = 0; at < rgba.length; at += 4) {
    for (let channel = 0; channel < 3; channel++)
      rgba[at + channel] = srgbToLinear((raw.data[at + channel] ?? 0) / 255);
    rgba[at + 3] = (raw.data[at + 3] ?? 0) / 255;
  }
  return rgba;
}

/**
 * Composite linear float src over dst, honouring blend mode, alpha
 * scale, clipping and mask. Alpha compositing is linear-light;
 * blend maths runs in encoded float space through the same
 * formulas as the preview (`blendPixelMode` float variant), so an
 * in-range stack exports what the preview shows and HDR values
 * extrapolate instead of clamping at white.
 */
function compositeFloatOver(
  dst: Float32Array,
  src: Float32Array,
  mode: BlendMode,
  alphaScale: number,
  clipAlpha?: Float32Array,
  maskAlpha?: Float32Array,
): void {
  for (let i = 0, p = 0; i < dst.length; i += 4, p++) {
    let sa = Math.min(1, Math.max(0, src[i + 3] ?? 0)) * alphaScale;
    if (clipAlpha) sa *= clipAlpha[p] ?? 0;
    if (maskAlpha) sa *= maskAlpha[p] ?? 0;
    if (mode === 'dissolve') {
      // Deterministic hash dither so exports are reproducible.
      const hash = ((p * 2654435761) >>> 0) / 4294967296;
      sa = hash < sa ? 1 : 0;
    }
    if (sa <= 0) continue;
    const da = dst[i + 3] ?? 0;
    if (mode === 'clear') {
      dst[i + 3] = da * (1 - sa);
      continue;
    }
    if (mode === 'behind') {
      const outA = da + sa * (1 - da);
      if (outA <= 0) continue;
      for (let c = 0; c < 3; c++)
        dst[i + c] = ((dst[i + c] ?? 0) * da + (src[i + c] ?? 0) * sa * (1 - da)) / outA;
      dst[i + 3] = outA;
      continue;
    }
    const outA = sa + da * (1 - sa);
    let blended: number[];
    if (mode === 'normal' || mode === 'dissolve' || da <= 0) {
      blended = [src[i] ?? 0, src[i + 1] ?? 0, src[i + 2] ?? 0];
    } else {
      const encoded = blendPixelMode(
        mode,
        [0, 1, 2].map((c) => linearToSrgbEncoded(dst[i + c] ?? 0) * 255),
        [0, 1, 2].map((c) => linearToSrgbEncoded(src[i + c] ?? 0) * 255),
        true,
      );
      blended = encoded.map((value) => srgbToLinear(value / 255));
    }
    for (let c = 0; c < 3; c++)
      dst[i + c] = ((blended[c] ?? 0) * sa + (dst[i + c] ?? 0) * da * (1 - sa)) / outA;
    dst[i + 3] = outA;
  }
}

/** Enabled layer mask as per-pixel alpha multipliers; null if none. */
async function maskAlphaOf(
  layer: ImageLayer,
  width: number,
  height: number,
): Promise<Float32Array | null> {
  if (!layer.maskPngBase64 || layer.maskEnabled === false) return null;
  const mask = await rawPng(layer.maskPngBase64);
  const alpha = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      alpha[y * width + x] =
        x < mask.width && y < mask.height ? (mask.data[(y * mask.width + x) * 4] ?? 0) / 255 : 0;
  return alpha;
}

/**
 * A layer's float source pixels: its master (smart stack rendered
 * exact-float) when it carries one, generated fill pixels for a
 * fill layer, otherwise its preview linearised — smart stacks on
 * 8-bit sources render exactly as the preview composite renders
 * them. Mask, opacity, styles and blend apply in the compositor,
 * never baked into the source.
 */
async function floatLayerSource(
  layer: ImageLayer,
  width: number,
  height: number,
): Promise<Float32Array> {
  if (layer.kind !== 'fill') {
    const masterRgba = smartFilteredMasterRgba(layer, width, height);
    if (masterRgba) return masterRgba;
    const master = masterPixels(layer);
    if (master) {
      if (master.width !== width || master.height !== height)
        throw new Error(
          `Layer float master is ${master.width}x${master.height} but the document is ` +
            `${width}x${height} — refusing to composite a desynced layer.`,
        );
      return master.rgba;
    }
  }
  let pixels: Raw =
    layer.kind === 'fill' && layer.fill
      ? { data: fillPixels(layer, width, height), width, height }
      : await rawPng(layer.pngBase64);
  if (pixels.width !== width || pixels.height !== height)
    return new Float32Array(width * height * 4);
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
  return linearRgbaOfRaw(pixels);
}

/**
 * Float stack composite of record (merge/stamp, depth export): the
 * same stack semantics as the preview composite — blend modes,
 * masks, clipping, layer styles, fill opacity, adjustment and
 * fill layers, smart-filter stacks — with layer sources taken
 * from their float masters and alpha compositing in linear light,
 * so HDR values survive the whole stack instead of only normal
 * blend at full opacity.
 */
export async function compositeFloatLayers(
  layers: ImageLayer[],
  width: number,
  height: number,
): Promise<Float32Array> {
  const out = new Float32Array(width * height * 4);
  let clipBaseAlpha: Float32Array | undefined;
  for (const layer of layers) {
    if (!layer.visible) continue;
    const clip = layer.clipped ? clipBaseAlpha : undefined;
    const mask = await maskAlphaOf(layer, width, height);
    if (layer.kind === 'adjustment' && layer.adjustment) {
      const spatialRadius = adjustmentSpatialRadius(layer.adjustment.type, layer.adjustment.params);
      let localGray: Float32Array | undefined;
      if (spatialRadius > 0) {
        const plane = new Float32Array(width * height);
        for (let p = 0, i = 0; i < out.length; i += 4, p++)
          plane[p] =
            (0.299 * linearToSrgbEncoded(out[i] ?? 0) +
              0.587 * linearToSrgbEncoded(out[i + 1] ?? 0) +
              0.114 * linearToSrgbEncoded(out[i + 2] ?? 0)) *
            255;
        localGray = blurredLuminance(plane, width, height, spatialRadius);
      }
      for (let p = 0, i = 0; i < out.length; i += 4, p++) {
        if (!out[i + 3]) continue;
        let a = layer.opacity;
        if (mask) a *= mask[p] ?? 0;
        if (clip) a *= clip[p] ?? 0;
        if (a <= 0) continue;
        const encoded = [0, 1, 2].map((c) => linearToSrgbEncoded(out[i + c] ?? 0) * 255);
        const adjusted = applyAdjustmentPixel(
          layer.adjustment.type,
          layer.adjustment.params,
          encoded[0] ?? 0,
          encoded[1] ?? 0,
          encoded[2] ?? 0,
          true,
          localGray?.[p],
        );
        for (let c = 0; c < 3; c++)
          out[i + c] = srgbToLinear(((encoded[c] ?? 0) * (1 - a) + (adjusted[c] ?? 0) * a) / 255);
      }
      continue;
    }
    const source = await floatLayerSource(layer, width, height);
    // Styles follow masked alpha, as in the preview composite.
    const alpha = Buffer.alloc(width * height);
    for (let p = 0; p < width * height; p++)
      alpha[p] = Math.round(
        Math.min(1, Math.max(0, source[p * 4 + 3] ?? 0)) * (mask ? (mask[p] ?? 0) : 1) * 255,
      );
    const rendered = new Float32Array(width * height * 4);
    for (const element of await layerStyleElements(layer, alpha, width, height))
      compositeFloatOver(
        rendered,
        element.raw ? linearRgbaOfRaw(element.raw) : source,
        element.mode,
        element.alphaScale,
        clip,
        element.raw ? undefined : (mask ?? undefined),
      );
    compositeFloatOver(out, rendered, layer.blendMode, 1);
    if (!layer.clipped) {
      // Nearest unclipped layer becomes the clipping base above it.
      clipBaseAlpha = new Float32Array(width * height);
      for (let p = 0; p < width * height; p++)
        clipBaseAlpha[p] =
          Math.min(1, Math.max(0, source[p * 4 + 3] ?? 0)) * (mask ? (mask[p] ?? 0) : 1);
    }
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
      const spatialRadius = adjustmentSpatialRadius(layer.adjustment.type, layer.adjustment.params);
      let localGray: Float32Array | undefined;
      if (spatialRadius > 0) {
        const plane = new Float32Array(doc.width * doc.height);
        for (let p = 0, i = 0; i < out.data.length; i += 4, p++)
          plane[p] = 0.299 * out.data[i]! + 0.587 * out.data[i + 1]! + 0.114 * out.data[i + 2]!;
        localGray = blurredLuminance(plane, doc.width, doc.height, spatialRadius);
      }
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
          false,
          localGray?.[p],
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
  // OpenEXR and Radiance HDR open as 32-bit documents: the float
  // master carries values outside 0..1, the PNG is its preview cache.
  const isExr = buffer.length >= 4 && buffer.readUInt32LE(0) === 20000630;
  const isRadiance =
    buffer.subarray(0, 10).toString('ascii') === '#?RADIANCE' ||
    buffer.subarray(0, 6).toString('ascii') === '#?RGBE';
  if (isExr || isRadiance) {
    const master = isExr
      ? await decodeExrToFloatTiff(buffer)
      : (() => {
          const image = decodeRadianceHdr(buffer);
          return floatTiff(image.width, image.height, image.rgba);
        })();
    const pixels = floatTiffPixels(master);
    if (!pixels) throw new Error(`${name}: HDR decode produced no float master.`);
    return {
      id: newId(),
      name,
      width: pixels.width,
      height: pixels.height,
      updatedAt: new Date().toISOString(),
      bitDepth: 32,
      layers: [
        {
          id: newId(),
          name: 'Background',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await previewPngBase64(pixels.rgba, pixels.width, pixels.height),
          floatTiffBase64: master.toString('base64'),
          floatMasterBitDepth: 32,
        },
        {
          id: newId(),
          name: 'Layer 1',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await blankPng(pixels.width, pixels.height),
        },
      ],
    };
  }
  // Cineon/DPX/PCX/SGI/IFF open through the built-in legacy codecs:
  // >8-bit, density, linear and HDR-transfer sources land as a
  // float master at their depth, the rest as an 8-bit document.
  const legacyFormat = detectFormat(buffer) ?? formatByExtension(name.split('.').pop() ?? '')?.id;
  if (isLegacyFormat(legacyFormat)) {
    const image = decodeLegacyFormat(legacyFormat, buffer);
    const preview = await sharp(Buffer.from(image.data), {
      raw: { width: image.width, height: image.height, channels: 4 },
    })
      .png()
      .toBuffer();
    return {
      id: newId(),
      name,
      width: image.width,
      height: image.height,
      updatedAt: new Date().toISOString(),
      ...(image.masterBitDepth ? { bitDepth: image.masterBitDepth } : {}),
      layers: [
        {
          id: newId(),
          name: 'Background',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: preview.toString('base64'),
          ...(image.linear && image.masterBitDepth
            ? {
                floatTiffBase64: floatTiff(image.width, image.height, image.linear).toString(
                  'base64',
                ),
                floatMasterBitDepth: image.masterBitDepth,
              }
            : {}),
        },
        {
          id: newId(),
          name: 'Layer 1',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await blankPng(image.width, image.height),
        },
      ],
    };
  }
  // HEIC/JXL/JPEG 2000/RAW open through the external decoders:
  // the depth-carrying intermediate lands as a float master at
  // its depth, the preview PNG is its clamped cache. A missing
  // tool refuses by name instead of falling through to sharp.
  const externalFormat =
    detectFormat(buffer) ?? formatByExtension(name.split('.').pop() ?? '')?.id ?? null;
  if (needsExternalDecoder(externalFormat)) {
    const decoded = await decodeExternalImage(externalFormat, buffer);
    const float = floatTiffInfo(decoded);
    const isFloat = float?.bitsPerSample === 32 && float?.sampleFormat === 3;
    const master = isFloat ? decoded : await depth16MasterTiff(decoded);
    if (master) {
      const pixels = floatTiffPixels(master);
      if (!pixels)
        throw new Error(`${name}: ${externalFormat.toUpperCase()} decode produced no master.`);
      const masterBitDepth = isFloat ? (32 as const) : (16 as const);
      return {
        id: newId(),
        name,
        width: pixels.width,
        height: pixels.height,
        updatedAt: new Date().toISOString(),
        bitDepth: masterBitDepth,
        layers: [
          {
            id: newId(),
            name: 'Background',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await previewPngBase64(pixels.rgba, pixels.width, pixels.height),
            floatTiffBase64: master.toString('base64'),
            floatMasterBitDepth: masterBitDepth,
          },
          {
            id: newId(),
            name: 'Layer 1',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await blankPng(pixels.width, pixels.height),
          },
        ],
      };
    }
    const meta = await sharp(decoded).metadata();
    const width = meta.width ?? 1;
    const height = meta.height ?? 1;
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
          pngBase64: (await sharp(decoded).ensureAlpha().png().toBuffer()).toString('base64'),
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
  // A float TIFF (32-bit, or 16-bit half; gray/RGB/RGBA, chunky or
  // planar, either byte order) opens as a 32-bit document normalised
  // to the canonical master layout, and a 16-bit PNG/TIFF as a
  // 16-bit document: the float master carries the full depth and
  // headroom, the PNG is its clamped 8-bit preview cache.
  const float = floatMasterFromTiff(buffer);
  const depth16 = float ? null : await depth16MasterTiff(buffer);
  const master = float?.master ?? depth16;
  const masterBitDepth = float ? (32 as const) : depth16 ? (16 as const) : undefined;
  const masterPixels = master ? floatTiffPixels(master) : null;
  const meta = masterPixels ? null : await sharp(buffer).metadata();
  const width = masterPixels?.width ?? meta?.width ?? 1;
  const height = masterPixels?.height ?? meta?.height ?? 1;
  const png = masterPixels
    ? Buffer.from(await previewPngBase64(masterPixels.rgba, width, height), 'base64')
    : await sharp(buffer).ensureAlpha().png().toBuffer();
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
