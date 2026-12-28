/** Part 2 of 2 — split from ../filter-maths.ts; entry re-exports all parts. */
import type { RgbaImage } from './part-01';
import {
  clampRadius,
  cloneImage,
  px,
  mapPixels,
  gaussianBlur,
  addNoise,
  neighbourhood,
} from './part-01';

export function highPass(img: RgbaImage, radius: number): RgbaImage {
  const blurred = gaussianBlur(img, radius);
  return mapPixels(img, (r, g, b, x, y) => {
    const [br, bg, bb] = px(blurred, x, y);
    return [r - br + 128, g - bg + 128, b - bb + 128];
  });
}

export function maximumFilter(img: RgbaImage, radius: number): RgbaImage {
  const r = clampRadius(radius);
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const channels = neighbourhood(img, x, y, r);
    return channels.map((values) => Math.max(...values)) as [number, number, number];
  });
}

export function minimumFilter(img: RgbaImage, radius: number): RgbaImage {
  const r = clampRadius(radius);
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const channels = neighbourhood(img, x, y, r);
    return channels.map((values) => Math.min(...values)) as [number, number, number];
  });
}

export function offsetFilter(
  img: RgbaImage,
  dx: number,
  dy: number,
  mode: 'wrap' | 'repeat' | 'transparent',
): RgbaImage {
  const out = cloneImage(img);
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      let sx = x - dx;
      let sy = y - dy;
      if (mode === 'wrap') {
        sx = ((sx % img.width) + img.width) % img.width;
        sy = ((sy % img.height) + img.height) % img.height;
      } else if (
        mode === 'transparent' &&
        (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height)
      ) {
        out.data[i + 3] = 0;
        continue;
      }
      const [r, g, b, a] = px(img, sx, sy);
      out.data[i] = r;
      out.data[i + 1] = g;
      out.data[i + 2] = b;
      out.data[i + 3] = a;
    }
  return out;
}

/** HSB/HSL filter: split into hue/saturation/brightness channels. */
export function hsbSplit(r: number, g: number, b: number) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const delta = max - min;
  let hue = 0;
  if (delta > 0) {
    if (max === r / 255) hue = ((g - b) / 255 / delta) % 6;
    else if (max === g / 255) hue = (b - r) / 255 / delta + 2;
    else hue = (r - g) / 255 / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return {
    hue,
    saturation: max === 0 ? 0 : delta / max,
    brightness: max,
    lightness: (max + min) / 2,
  };
}

/** Gallery representatives: Cutout posterize, Film Grain, Grain. */
export const cutoutFilter = (img: RgbaImage, levels: number) => {
  const steps = Math.max(2, Math.round(levels));
  const quantise = (v: number) => Math.round((v / 255) * (steps - 1)) * (255 / (steps - 1));
  return mapPixels(img, (r, g, b) => [quantise(r), quantise(g), quantise(b)]);
};

export const filmGrainFilter = (img: RgbaImage, grain: number, seed = 1) =>
  addNoise(cutoutFilter(img, 16), grain, 'gaussian', true, seed);

export interface SmartFilterEntry {
  id: string;
  filterId: string;
  enabled: boolean;
  blendMode: 'normal' | 'multiply' | 'screen' | 'overlay';
  opacity: number;
  maskDensity: number;
  maskFeather: number;
  params: Record<string, number>;
}

export function smartFilterStackOps(stack: SmartFilterEntry[]) {
  return {
    add: (entry: SmartFilterEntry) => [...stack, entry],
    remove: (id: string) => stack.filter((entry) => entry.id !== id),
    move: (id: string, direction: -1 | 1) => {
      const index = stack.findIndex((entry) => entry.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= stack.length) return [...stack];
      const next = [...stack];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    },
    toggle: (id: string) =>
      stack.map((entry) => (entry.id === id ? { ...entry, enabled: !entry.enabled } : entry)),
  };
}

export const blendChannel = (
  base: number,
  filtered: number,
  mode: SmartFilterEntry['blendMode'],
) => {
  if (mode === 'multiply') return (base * filtered) / 255;
  if (mode === 'screen') return 255 - ((255 - base) * (255 - filtered)) / 255;
  if (mode === 'overlay')
    return base < 128
      ? (2 * base * filtered) / 255
      : 255 - (2 * (255 - base) * (255 - filtered)) / 255;
  return filtered;
};

/** Per-filter blending + mask density mix; Fade uses the same path. */
export function mixFiltered(
  base: RgbaImage,
  filtered: RgbaImage,
  mode: SmartFilterEntry['blendMode'],
  opacity: number,
  maskDensity = 1,
): RgbaImage {
  const mix = Math.max(0, Math.min(1, opacity)) * Math.max(0, Math.min(1, maskDensity));
  return mapPixels(base, (r, g, b, x, y) => {
    const [fr, fg, fb] = px(filtered, x, y);
    return [
      r + (blendChannel(r, fr, mode) - r) * mix,
      g + (blendChannel(g, fg, mode) - g) * mix,
      b + (blendChannel(b, fb, mode) - b) * mix,
    ];
  });
}

export interface LastFilter {
  filterId: string;
  params: Record<string, number>;
}

export const repeatLastFilter = (last: LastFilter | null): LastFilter | null =>
  last ? { filterId: last.filterId, params: { ...last.params } } : null;

export type ColourMode = 'rgb' | 'cmyk' | 'grayscale' | 'lab' | 'indexed' | 'bitmap';
export function filterAvailability(mode: ColourMode, depth: 8 | 16 | 32) {
  const reasons: Record<string, string> = {};
  if (mode === 'bitmap') reasons.all = 'Filters unavailable in Bitmap mode';
  if (mode === 'indexed') reasons.gallery = 'Gallery filters unavailable in Indexed Colour';
  if (mode === 'cmyk') reasons.render = 'Render Clouds unavailable in CMYK';
  if (depth === 32) reasons.gallery = 'Gallery filters unavailable at 32-bit';
  if (depth === 16) reasons.pixelate = 'Some Pixelate filters unavailable at 16-bit';
  return { available: mode !== 'bitmap', reasons };
}

export function imageStats(img: RgbaImage) {
  let sum = 0;
  const changed = 0;
  const n = img.width * img.height;
  for (let i = 0; i < n; i++)
    sum += (img.data[i * 4]! + img.data[i * 4 + 1]! + img.data[i * 4 + 2]!) / 3;
  return { meanLuminance: n ? sum / n : 0, pixels: n, changed };
}

export function diffStats(before: RgbaImage, after: RgbaImage) {
  let changed = 0;
  let totalDelta = 0;
  const n = Math.min(before.width * before.height, after.width * after.height);
  for (let i = 0; i < n; i++) {
    const delta =
      Math.abs(before.data[i * 4]! - after.data[i * 4]!) +
      Math.abs(before.data[i * 4 + 1]! - after.data[i * 4 + 1]!) +
      Math.abs(before.data[i * 4 + 2]! - after.data[i * 4 + 2]!);
    if (delta > 0) changed++;
    totalDelta += delta;
  }
  return { changedPixels: changed, meanDelta: n ? totalDelta / n : 0 };
}
