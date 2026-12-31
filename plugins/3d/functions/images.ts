import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type {
  BlenderGeneratedImageType,
  BlenderImage,
  BlenderImageAlphaMode,
  BlenderImageColorSpace,
  BlenderImageExtension,
  BlenderImageInterpolation,
  BlenderImageSource,
  BlenderMaterial,
  BlenderPaintBlendMode,
  BlenderPaintChannel,
  BlenderPaintSlot,
  BlenderSceneDocument,
  Vec2,
  Vec3,
} from './scene-types';

/** Image data-blocks + texture paint slots (slice 23, §8).
 * Generated images compute pixels deterministically until painted
 * or uploaded, then materialise as packed RGBA bytes (base64,
 * row-major, top row first, sRGB-encoded). Sampling honours
 * extension / interpolation / colour space / alpha mode exactly
 * like Blender's Image Texture node; paint strokes and the
 * paint-slot layer composite run here so panel, viewport, glTF
 * export and MCP agents share one engine. */

export const MAX_IMAGE_SIZE = 512;
export const MAX_IMAGES = 64;

export const SOURCES = ['generated', 'packed', 'external'] as const;
export const GENERATED = ['blank', 'uvGrid', 'colorGrid'] as const;
export const COLOR_SPACES = ['sRGB', 'linear', 'nonColor', 'acescg'] as const;
export const ALPHA_MODES = ['straight', 'premultiplied', 'none'] as const;
export const INTERPOLATIONS = ['linear', 'closest', 'cubic', 'smart'] as const;
export const EXTENSIONS = ['repeat', 'clip', 'extend', 'mirror'] as const;
export const PAINT_CHANNELS = ['baseColor', 'roughness', 'metallic', 'normal', 'emission'] as const;
export const PAINT_BLEND_MODES = [
  'mix',
  'multiply',
  'add',
  'subtract',
  'overlay',
  'screen',
  'darken',
  'lighten',
] as const;

const clamp = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const pick = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
  list.includes(value as T) ? (value as T) : fallback;

export function srgbToLinear(v: number): number {
  const c = clamp01(v);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
export function linearToSrgb(v: number): number {
  const c = Math.max(0, v);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

function base64ToBytes(value: string): Uint8Array | null {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch (error) {
    ignoreCaughtError('decode base64 image', error, 'invalid base64 reads as no image bytes');
    return null;
  }
}
function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function defaultImage(
  id: string,
  name: string,
  patch: Partial<BlenderImage> = {},
): BlenderImage {
  return normalizeImage({
    id,
    name,
    width: 256,
    height: 256,
    source: 'generated',
    generatedType: 'blank',
    generatedColor: [0.8, 0.8, 0.8, 1],
    colorSpace: 'sRGB',
    alphaMode: 'straight',
    interpolation: 'linear',
    extension: 'repeat',
    fakeUser: false,
    ...patch,
  });
}

export function normalizeImage(value: unknown): BlenderImage {
  const m = (value ?? {}) as Partial<BlenderImage>;
  const width = Math.round(clamp(m.width, 1, MAX_IMAGE_SIZE, 256));
  const height = Math.round(clamp(m.height, 1, MAX_IMAGE_SIZE, 256));
  const color = Array.isArray(m.generatedColor) ? m.generatedColor : [];
  let pixelsBase64: string | undefined;
  if (typeof m.pixelsBase64 === 'string' && m.pixelsBase64) {
    const bytes = base64ToBytes(m.pixelsBase64);
    if (bytes && bytes.length === width * height * 4) pixelsBase64 = m.pixelsBase64;
  }
  const source = pick<BlenderImageSource>(SOURCES, m.source, pixelsBase64 ? 'packed' : 'generated');
  return {
    id: typeof m.id === 'string' && m.id ? m.id.slice(0, 100) : 'image',
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 200) : 'Image',
    width,
    height,
    source: pixelsBase64 ? source : source === 'external' ? 'external' : 'generated',
    generatedType: pick<BlenderGeneratedImageType>(GENERATED, m.generatedType, 'blank'),
    generatedColor: [
      clamp(color[0], 0, 1, 0.8),
      clamp(color[1], 0, 1, 0.8),
      clamp(color[2], 0, 1, 0.8),
      clamp(color[3], 0, 1, 1),
    ],
    colorSpace: pick<BlenderImageColorSpace>(COLOR_SPACES, m.colorSpace, 'sRGB'),
    alphaMode: pick<BlenderImageAlphaMode>(ALPHA_MODES, m.alphaMode, 'straight'),
    interpolation: pick<BlenderImageInterpolation>(INTERPOLATIONS, m.interpolation, 'linear'),
    extension: pick<BlenderImageExtension>(EXTENSIONS, m.extension, 'repeat'),
    fakeUser: m.fakeUser === true,
    ...(typeof m.filepath === 'string' && m.filepath ? { filepath: m.filepath.slice(0, 500) } : {}),
    ...(pixelsBase64 ? { pixelsBase64 } : {}),
  };
}

export function normalizePaintSlot(value: unknown, imageIds: Set<string>): BlenderPaintSlot {
  const m = (value ?? {}) as Partial<BlenderPaintSlot>;
  return {
    id: typeof m.id === 'string' && m.id ? m.id.slice(0, 100) : 'paint-slot',
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 200) : 'Paint Slot',
    channel: pick<BlenderPaintChannel>(PAINT_CHANNELS, m.channel, 'baseColor'),
    imageId: m.imageId && imageIds.has(m.imageId) ? m.imageId : null,
    blendMode: pick<BlenderPaintBlendMode>(PAINT_BLEND_MODES, m.blendMode, 'mix'),
    opacity: clamp(m.opacity, 0, 1, 1),
    uvMap: typeof m.uvMap === 'string' ? m.uvMap.slice(0, 100) : '',
  };
}

/** Junk-tolerant document normalisation: unique image ids/names,
 * paint slots pointing at real images, active slot in range. */
export function normalizeImages(document: BlenderSceneDocument): BlenderImage[] {
  const seen = new Set<string>();
  const images: BlenderImage[] = [];
  for (const raw of (document.images ?? []).slice(0, MAX_IMAGES)) {
    const image = normalizeImage(raw);
    if (seen.has(image.id)) continue;
    seen.add(image.id);
    image.name = uniqueImageName(images, image.name);
    images.push(image);
  }
  document.images = images;
  const ids = new Set(images.map((i) => i.id));
  for (const material of document.materials ?? []) {
    const slots = (material.paintSlots ?? []).slice(0, 64).map((s) => normalizePaintSlot(s, ids));
    const slotIds = new Set<string>();
    material.paintSlots = slots.filter((s) => {
      if (slotIds.has(s.id)) return false;
      slotIds.add(s.id);
      return true;
    });
    material.activePaintSlot = Math.min(
      Math.max(0, Math.round(material.activePaintSlot ?? 0)),
      Math.max(0, material.paintSlots.length - 1),
    );
  }
  return images;
}

export function uniqueImageName(images: BlenderImage[], base: string): string {
  const names = new Set(images.map((i) => i.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}

export function findImage(document: BlenderSceneDocument, ref: string): BlenderImage | undefined {
  const images = document.images ?? [];
  return images.find((i) => i.id === ref) ?? images.find((i) => i.name === ref);
}

/** Deterministic generated pixel (sRGB bytes) at x/y. UV grid is
 * Blender's checker + cross; colour grid is the hue/sat ramp. */
function generatedPixel(
  image: BlenderImage,
  x: number,
  y: number,
): [number, number, number, number] {
  const u = (x + 0.5) / image.width;
  const v = 1 - (y + 0.5) / image.height;
  if (image.generatedType === 'uvGrid') {
    const cell = 8;
    const cx = Math.floor(u * cell);
    const cy = Math.floor(v * cell);
    const checker = (cx + cy) % 2 === 0;
    const cross =
      Math.abs(u * cell - Math.round(u * cell)) < 0.04 ||
      Math.abs(v * cell - Math.round(v * cell)) < 0.04;
    const base: Vec3 = checker ? [0.75, 0.75, 0.75] : [0.25, 0.25, 0.25];
    const rgb: Vec3 = cross ? [1, 0.2, 0.2] : base;
    return [rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, 255];
  }
  if (image.generatedType === 'colorGrid') {
    const hue = u * 6;
    const seg = Math.floor(hue) % 6;
    const f = hue - Math.floor(hue);
    const table: Vec3[] = [
      [1, f, 0],
      [1 - f, 1, 0],
      [0, 1, f],
      [0, 1 - f, 1],
      [f, 0, 1],
      [1, 0, 1 - f],
    ];
    const rgb = table[seg] as Vec3;
    const sat = 0.25 + 0.75 * v;
    return [
      (1 - (1 - rgb[0]) * sat) * 255,
      (1 - (1 - rgb[1]) * sat) * 255,
      (1 - (1 - rgb[2]) * sat) * 255,
      255,
    ];
  }
  const [r, g, b, a] = image.generatedColor;
  return [linearToSrgb(r) * 255, linearToSrgb(g) * 255, linearToSrgb(b) * 255, a * 255];
}

export const pixelCache = new WeakMap<BlenderImage, { key: string; bytes: Uint8Array }>();

/** RGBA bytes for the image: packed pixels, else generated.
 * Cached per data-block (sampling/compositing is per-texel). */
export function imagePixels(image: BlenderImage): Uint8Array {
  const key =
    image.pixelsBase64 ??
    `${image.generatedType}:${image.width}x${image.height}:${image.generatedColor.join(',')}`;
  const cached = pixelCache.get(image);
  if (cached && cached.key === key) return cached.bytes;
  if (image.pixelsBase64) {
    const bytes = base64ToBytes(image.pixelsBase64);
    if (bytes && bytes.length === image.width * image.height * 4) {
      pixelCache.set(image, { key, bytes });
      return bytes;
    }
  }
  const bytes = new Uint8Array(image.width * image.height * 4);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const px = generatedPixel(image, x, y);
      const o = (y * image.width + x) * 4;
      bytes[o] = px[0];
      bytes[o + 1] = px[1];
      bytes[o + 2] = px[2];
      bytes[o + 3] = px[3];
    }
  }
  pixelCache.set(image, { key, bytes });
  return bytes;
}

/** Materialise generated pixels as packed (painting/upload path). */
export function packImage(image: BlenderImage): BlenderImage {
  image.pixelsBase64 = bytesToBase64(imagePixels(image));
  if (image.source === 'generated') image.source = 'packed';
  return image;
}

export function setImagePixels(image: BlenderImage, bytes: Uint8Array): void {
  if (bytes.length !== image.width * image.height * 4) {
    throw new Error(
      `Pixel buffer ${bytes.length} does not match ${image.width}x${image.height} RGBA`,
    );
  }
  image.pixelsBase64 = bytesToBase64(bytes);
  image.source = 'packed';
}

function wrapCoordinate(t: number, extension: BlenderImageExtension): number | null {
  if (extension === 'clip') return t < 0 || t > 1 ? null : t;
  if (extension === 'extend') return clamp01(t);
  if (extension === 'mirror') {
    const m = ((t % 2) + 2) % 2;
    return m > 1 ? 2 - m : m;
  }
  return ((t % 1) + 1) % 1;
}

export interface ImageSampleOptions {
  extension?: BlenderImageExtension;
  interpolation?: BlenderImageInterpolation;
  colorSpace?: BlenderImageColorSpace;
}

/** Sample at UV (v=0 bottom, Blender convention) returning linear
 * RGB + alpha. Colour space conversion: sRGB/ACEScg decode to
 * linear, linear/nonColor pass through. */
export function sampleImage(
  image: BlenderImage,
  uv: Vec2,
  options: ImageSampleOptions = {},
): { color: Vec3; alpha: number } {
  const extension = options.extension ?? image.extension;
  const interpolation = options.interpolation ?? image.interpolation;
  const colorSpace = options.colorSpace ?? image.colorSpace;
  const u = wrapCoordinate(uv[0], extension);
  const v = wrapCoordinate(uv[1], extension);
  if (u === null || v === null) return { color: [0, 0, 0], alpha: 0 };
  const pixels = imagePixels(image);
  const texel = (x: number, y: number): [number, number, number, number] => {
    const cx = Math.min(image.width - 1, Math.max(0, x));
    const cy = Math.min(image.height - 1, Math.max(0, y));
    const o = (cy * image.width + cx) * 4;
    return [
      (pixels[o] as number) / 255,
      (pixels[o + 1] as number) / 255,
      (pixels[o + 2] as number) / 255,
      (pixels[o + 3] as number) / 255,
    ];
  };
  // Pixel-centre coordinates; v flips because row 0 is the top.
  const px = u * image.width - 0.5;
  const py = (1 - v) * image.height - 0.5;
  let rgba: [number, number, number, number];
  if (interpolation === 'closest') {
    rgba = texel(Math.round(px), Math.round(py));
  } else {
    // linear / cubic / smart share bilinear at this resolution;
    // cubic sharpens the weights (Catmull-Rom-ish smoothstep).
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    let fx = px - x0;
    let fy = py - y0;
    if (interpolation === 'cubic' || interpolation === 'smart') {
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
    }
    const c00 = texel(x0, y0);
    const c10 = texel(x0 + 1, y0);
    const c01 = texel(x0, y0 + 1);
    const c11 = texel(x0 + 1, y0 + 1);
    rgba = [0, 1, 2, 3].map((i) => {
      const top = (c00[i] as number) * (1 - fx) + (c10[i] as number) * fx;
      const bottom = (c01[i] as number) * (1 - fx) + (c11[i] as number) * fx;
      return top * (1 - fy) + bottom * fy;
    }) as [number, number, number, number];
  }
  let [r, g, b, a] = rgba;
  if (image.alphaMode === 'none') a = 1;
  if (image.alphaMode === 'premultiplied' && a > 0) {
    r = clamp01(r / a);
    g = clamp01(g / a);
    b = clamp01(b / a);
  }
  const decode = colorSpace === 'sRGB' || colorSpace === 'acescg';
  return {
    color: decode ? [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)] : [r, g, b],
    alpha: a,
  };
}

/** Equirectangular environment sample from a direction vector. */
export function sampleEnvironment(
  image: BlenderImage,
  direction: Vec3,
  options: ImageSampleOptions = {},
): { color: Vec3; alpha: number } {
  const len = Math.hypot(direction[0], direction[1], direction[2]) || 1;
  const [x, y, z] = [direction[0] / len, direction[1] / len, direction[2] / len];
  const u = 0.5 + Math.atan2(x, -z) / (2 * Math.PI);
  const v = 0.5 + Math.asin(Math.min(1, Math.max(-1, y))) / Math.PI;
  return sampleImage(image, [u, v], { extension: 'repeat', ...options });
}

export function blendPaintColor(
  base: Vec3,
  layer: Vec3,
  mode: BlenderPaintBlendMode,
  factor: number,
): Vec3 {
  const f = clamp01(factor);
  const per = (b: number, l: number): number => {
    switch (mode) {
      case 'multiply':
        return b * l;
      case 'add':
        return b + l;
      case 'subtract':
        return b - l;
      case 'screen':
        return 1 - (1 - b) * (1 - l);
      case 'overlay':
        return b < 0.5 ? 2 * b * l : 1 - 2 * (1 - b) * (1 - l);
      case 'darken':
        return Math.min(b, l);
      case 'lighten':
        return Math.max(b, l);
      default:
        return l;
    }
  };
  return [
    clamp01(base[0] + (per(base[0], layer[0]) - base[0]) * f),
    clamp01(base[1] + (per(base[1], layer[1]) - base[1]) * f),
    clamp01(base[2] + (per(base[2], layer[2]) - base[2]) * f),
  ];
}

export interface TexturePaintStroke {
  /** Dab centres in UV space. */
  points: Vec2[];
  /** Brush radius in UV units. */
  radius: number;
  /** Brush colour, linear RGB. */
  color: Vec3;
  strength: number;
  blendMode: BlenderPaintBlendMode;
  /** 0 = hard edge, 1 = full smooth falloff. */
  falloff: number;
}

/** Paint a UV stroke into the image (materialises packed pixels).
 * Returns the number of texels touched. */
export function paintTextureStroke(image: BlenderImage, stroke: TexturePaintStroke): number {
  const pixels = imagePixels(image);
  const radius = Math.min(1, Math.max(0.001, stroke.radius));
  const strength = clamp01(stroke.strength);
  const falloff = clamp01(stroke.falloff);
  const brush: Vec3 = [
    linearToSrgb(stroke.color[0]),
    linearToSrgb(stroke.color[1]),
    linearToSrgb(stroke.color[2]),
  ];
  let touched = 0;
  for (const point of stroke.points.slice(0, 4096)) {
    const cx = point[0] * image.width;
    const cy = (1 - point[1]) * image.height;
    const rx = radius * image.width;
    const ry = radius * image.height;
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(image.width - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(image.height - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const dist = Math.hypot(dx, dy);
        if (dist > 1) continue;
        const edge = falloff === 0 ? 1 : clamp01((1 - dist) / falloff);
        const factor = strength * edge * edge * (3 - 2 * edge);
        if (factor <= 0) continue;
        const o = (y * image.width + x) * 4;
        const base: Vec3 = [
          (pixels[o] as number) / 255,
          (pixels[o + 1] as number) / 255,
          (pixels[o + 2] as number) / 255,
        ];
        const mixed = blendPaintColor(base, brush, stroke.blendMode, factor);
        pixels[o] = Math.round(mixed[0] * 255);
        pixels[o + 1] = Math.round(mixed[1] * 255);
        pixels[o + 2] = Math.round(mixed[2] * 255);
        pixels[o + 3] = Math.round(
          ((pixels[o + 3] as number) / 255 + (1 - (pixels[o + 3] as number) / 255) * factor) * 255,
        );
        touched++;
      }
    }
  }
  setImagePixels(image, pixels);
  return touched;
}

export type PaintSlotOperator =
  'add' | 'remove' | 'duplicate' | 'moveUp' | 'moveDown' | 'setActive' | 'update';

export interface PaintSlotOperatorOptions {
  index?: number | undefined;
  slot?: PartialUndefined<BlenderPaintSlot> | undefined;
  newId?: string | undefined;
}

export function applyPaintSlotOperator(
  document: BlenderSceneDocument,
  material: BlenderMaterial,
  operator: PaintSlotOperator,
  options: PaintSlotOperatorOptions = {},
): BlenderPaintSlot[] {
  normalizeImages(document);
  const slots = material.paintSlots ?? [];
  const index = Math.min(
    Math.max(0, Math.round(options.index ?? material.activePaintSlot ?? 0)),
    Math.max(0, slots.length - 1),
  );
  const ids = new Set((document.images ?? []).map((i) => i.id));
  switch (operator) {
    case 'add': {
      const slot = normalizePaintSlot(
        {
          id: options.newId ?? `paint-slot:${slots.length + 1}`,
          name: options.slot?.name ?? `Paint Slot ${slots.length + 1}`,
          channel: options.slot?.channel ?? 'baseColor',
          imageId: options.slot?.imageId ?? null,
          blendMode: options.slot?.blendMode ?? 'mix',
          opacity: options.slot?.opacity ?? 1,
          uvMap: options.slot?.uvMap ?? '',
        },
        ids,
      );
      slots.push(slot);
      material.activePaintSlot = slots.length - 1;
      break;
    }
    case 'remove':
      if (slots.length) slots.splice(index, 1);
      material.activePaintSlot = Math.min(index, Math.max(0, slots.length - 1));
      break;
    case 'duplicate': {
      const source = slots[index];
      if (!source) throw new Error('No paint slot to duplicate');
      slots.splice(index + 1, 0, {
        ...source,
        id: options.newId ?? `${source.id}.copy`,
        name: `${source.name} Copy`,
      });
      material.activePaintSlot = index + 1;
      break;
    }
    case 'moveUp':
    case 'moveDown': {
      const target = operator === 'moveUp' ? index - 1 : index + 1;
      if (target < 0 || target >= slots.length) break;
      const [moved] = slots.splice(index, 1);
      slots.splice(target, 0, moved as BlenderPaintSlot);
      material.activePaintSlot = target;
      break;
    }
    case 'setActive':
      material.activePaintSlot = index;
      break;
    case 'update': {
      const slot = slots[index];
      if (!slot) throw new Error('No paint slot to update');
      slots[index] = normalizePaintSlot({ ...slot, ...options.slot, id: slot.id }, ids);
      break;
    }
  }
  material.paintSlots = slots;
  normalizeImages(document);
  return material.paintSlots ?? [];
}

/** Composite the paint-slot stack for one channel at a UV point
 * over a base colour (linear). */
export function samplePaintChannel(
  document: BlenderSceneDocument,
  material: BlenderMaterial,
  channel: BlenderPaintChannel,
  uv: Vec2,
  base: Vec3,
): Vec3 {
  let result = base;
  for (const slot of material.paintSlots ?? []) {
    if (slot.channel !== channel || !slot.imageId) continue;
    const image = findImage(document, slot.imageId);
    if (!image) continue;
    const sampled = sampleImage(image, uv);
    result = blendPaintColor(result, sampled.color, slot.blendMode, slot.opacity * sampled.alpha);
  }
  return result;
}

/** Composite one channel to an RGBA byte grid (viewport/glTF
 * texture), or null when the material has no slot for it. */
export function compositePaintChannel(
  document: BlenderSceneDocument,
  material: BlenderMaterial,
  channel: BlenderPaintChannel,
  base: Vec3,
  size = 256,
): { width: number; height: number; pixels: Uint8Array } | null {
  const slots = (material.paintSlots ?? []).filter((s) => s.channel === channel && s.imageId);
  if (!slots.length) return null;
  const width = Math.min(MAX_IMAGE_SIZE, Math.max(1, Math.round(size)));
  const height = width;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const uv: Vec2 = [(x + 0.5) / width, 1 - (y + 0.5) / height];
      const color = samplePaintChannel(document, material, channel, uv, base);
      const o = (y * width + x) * 4;
      pixels[o] = Math.round(linearToSrgb(color[0]) * 255);
      pixels[o + 1] = Math.round(linearToSrgb(color[1]) * 255);
      pixels[o + 2] = Math.round(linearToSrgb(color[2]) * 255);
      pixels[o + 3] = 255;
    }
  }
  return { width, height, pixels };
}

export interface ImageStatistics {
  total: number;
  packed: number;
  generated: number;
  external: number;
  users: Record<string, number>;
  unused: string[];
}

export function imageStatistics(document: BlenderSceneDocument): ImageStatistics {
  const images = document.images ?? [];
  const users: Record<string, number> = {};
  const bump = (id: string | null | undefined) => {
    if (id) users[id] = (users[id] ?? 0) + 1;
  };
  for (const material of document.materials ?? []) {
    for (const slot of material.paintSlots ?? []) bump(slot.imageId);
    for (const node of material.nodeTree?.nodes ?? []) {
      if (node.type === 'imageTexture' || node.type === 'environmentTexture') {
        const ref = typeof node.props.image === 'string' ? node.props.image : '';
        if (ref) bump(findImage(document, ref)?.id);
      }
    }
  }
  return {
    total: images.length,
    packed: images.filter((i) => i.pixelsBase64).length,
    generated: images.filter((i) => i.source === 'generated').length,
    external: images.filter((i) => i.source === 'external').length,
    users,
    unused: images.filter((i) => !users[i.id] && !i.fakeUser).map((i) => i.id),
  };
}

export type ImageOperator =
  'duplicate' | 'delete' | 'purgeUnused' | 'toggleFakeUser' | 'pack' | 'reload';

export function applyImageOperator(
  document: BlenderSceneDocument,
  operator: ImageOperator,
  imageId?: string,
  newId?: string,
): BlenderImage[] {
  normalizeImages(document);
  const images = document.images ?? [];
  if (operator === 'purgeUnused') {
    const unused = new Set(imageStatistics(document).unused);
    document.images = images.filter((i) => !unused.has(i.id));
    normalizeImages(document);
    return document.images ?? [];
  }
  const image = imageId ? findImage(document, imageId) : undefined;
  if (!image) throw new Error('Image not found');
  switch (operator) {
    case 'duplicate': {
      const copy = normalizeImage({
        ...image,
        id: newId ?? `${image.id}.copy`,
        name: uniqueImageName(images, `${image.name} Copy`),
      });
      images.push(copy);
      break;
    }
    case 'delete':
      document.images = images.filter((i) => i.id !== image.id);
      break;
    case 'toggleFakeUser':
      image.fakeUser = !image.fakeUser;
      break;
    case 'pack':
      packImage(image);
      break;
    case 'reload':
      // Generated images regenerate; packed/external keep the
      // packed copy (the reloadable source of truth on the server).
      if (image.source === 'generated') delete image.pixelsBase64;
      break;
  }
  normalizeImages(document);
  return document.images ?? [];
}
