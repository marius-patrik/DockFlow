/**
 * Image slice 32 (§47): perspective quad, warp presets, puppet
 * pins and content-aware seam carving. Inverse-mapped sampling.
 */
import { makeRgba, type RgbaImage } from '../image-layers/blend-maths';
import { type Point, type ResampleKernel, sampleImage } from './affine';

/** Homography [h0..h7] (h8=1) mapping src quad corners to dst quad. */
export function homographyFromQuads(src: Point[], dst: Point[]): number[] | null {
  if (src.length !== 4 || dst.length !== 4) return null;
  const rows: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]!;
    const { x: u, y: v } = dst[i]!;
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  // Gaussian elimination with partial pivoting (8 unknowns).
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++)
      if (Math.abs(rows[r]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = r;
    if (Math.abs(rows[pivot]![col]!) < 1e-12) return null;
    [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const factor = rows[r]![col]! / rows[col]![col]!;
      for (let c = col; c < 9; c++) rows[r]![c]! -= factor * rows[col]![c]!;
    }
  }
  return rows.map((row, i) => row[8]! / row[i]!);
}

export function applyHomography(h: number[], p: Point): Point {
  const w = h[6]! * p.x + h[7]! * p.y + 1;
  return {
    x: (h[0]! * p.x + h[1]! * p.y + h[2]!) / w,
    y: (h[3]! * p.x + h[4]! * p.y + h[5]!) / w,
  };
}

/** Distort/perspective: dst quad corners receive src quad corners. */
export function perspectiveImage(
  src: RgbaImage,
  dstQuad: Point[],
  kernel: ResampleKernel = 'bilinear',
): RgbaImage {
  const out = makeRgba(src.width, src.height);
  const srcQuad = [
    { x: 0, y: 0 },
    { x: src.width - 1, y: 0 },
    { x: src.width - 1, y: src.height - 1 },
    { x: 0, y: src.height - 1 },
  ];
  const inverse = homographyFromQuads(dstQuad, srcQuad);
  if (!inverse) return out;
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++) {
      const p = applyHomography(inverse, { x, y });
      sampleImage(src, p.x, p.y, kernel, out.data, (y * src.width + x) * 4);
    }
  return out;
}

export const WARP_PRESETS = [
  'arc',
  'arch',
  'bulge',
  'flag',
  'wave',
  'fish',
  'inflate',
  'squeeze',
  'twist',
  'cylinder',
] as const;
export type WarpPreset = (typeof WARP_PRESETS)[number];

/**
 * Normalised displacement: given output (u,v) in 0..1 and bend
 * -1..1, return source (u,v). Bend 0 is identity for every preset.
 */
export function warpSourcePoint(preset: WarpPreset, bend: number, u: number, v: number): Point {
  const b = Math.max(-1, Math.min(1, bend));
  const cx = u - 0.5;
  const cy = v - 0.5;
  switch (preset) {
    case 'arc':
      return { x: u, y: v + b * 0.25 * (1 - (2 * cx) ** 2) };
    case 'arch':
      return { x: u, y: v - b * 0.2 * Math.cos(cx * Math.PI) };
    case 'bulge': {
      const s = 1 - b * 0.35 * Math.exp(-(cx ** 2 + cy ** 2) * 6);
      return { x: 0.5 + cx * s, y: 0.5 + cy * s };
    }
    case 'flag':
      return { x: u, y: v + b * 0.08 * Math.sin(u * Math.PI * 2) * u };
    case 'wave':
      return {
        x: u + b * 0.05 * Math.sin(v * Math.PI * 4),
        y: v + b * 0.05 * Math.sin(u * Math.PI * 4),
      };
    case 'fish': {
      const r = Math.hypot(cx, cy);
      const s = 1 - b * 0.4 * Math.max(0, 1 - r * 2);
      return { x: 0.5 + cx * s, y: 0.5 + cy * s };
    }
    case 'inflate': {
      const s = 1 - b * 0.3 * (1 - (2 * cy) ** 2);
      return { x: 0.5 + cx * s, y: v };
    }
    case 'squeeze': {
      const s = 1 + b * 0.35 * (1 - (2 * cy) ** 2);
      return { x: 0.5 + cx * s, y: v };
    }
    case 'twist': {
      const angle = b * Math.PI * 0.5 * Math.max(0, 1 - Math.hypot(cx, cy) * 2);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return { x: 0.5 + cx * cos - cy * sin, y: 0.5 + cx * sin + cy * cos };
    }
    case 'cylinder': {
      const a = b * 1.2;
      if (Math.abs(a) < 1e-6) return { x: u, y: v };
      return { x: 0.5 + Math.tan(cx * a) / (2 * Math.tan(a / 2)), y: v };
    }
  }
}

export function warpImage(
  src: RgbaImage,
  preset: WarpPreset,
  bend: number,
  kernel: ResampleKernel = 'bilinear',
): RgbaImage {
  const out = makeRgba(src.width, src.height);
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++) {
      const p = warpSourcePoint(
        preset,
        bend,
        x / Math.max(1, src.width - 1),
        y / Math.max(1, src.height - 1),
      );
      sampleImage(
        src,
        p.x * (src.width - 1),
        p.y * (src.height - 1),
        kernel,
        out.data,
        (y * src.width + x) * 4,
      );
    }
  return out;
}

export interface PuppetPin {
  from: Point;
  to: Point;
  fixed?: boolean;
}

/** IDW puppet displacement: source point for an output point. */
export function puppetSourcePoint(pins: PuppetPin[], p: Point): Point {
  let weightSum = 0;
  let dx = 0;
  let dy = 0;
  for (const pin of pins) {
    const dist2 = (p.x - pin.to.x) ** 2 + (p.y - pin.to.y) ** 2;
    const weight = 1 / (dist2 + 25);
    weightSum += weight;
    dx += weight * (pin.from.x - pin.to.x);
    dy += weight * (pin.from.y - pin.to.y);
  }
  if (weightSum === 0) return p;
  return { x: p.x + dx / weightSum, y: p.y + dy / weightSum };
}

export function puppetWarpImage(src: RgbaImage, pins: PuppetPin[]): RgbaImage {
  const out = makeRgba(src.width, src.height);
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++) {
      const p = puppetSourcePoint(pins, { x, y });
      sampleImage(src, p.x, p.y, 'bilinear', out.data, (y * src.width + x) * 4);
    }
  return out;
}

/** Gradient-magnitude energy; protected mask adds a large penalty. */
export function seamEnergy(src: RgbaImage, protect?: Float32Array): Float32Array {
  const { width, height, data } = src;
  const energy = new Float32Array(width * height);
  const lum = (x: number, y: number) => {
    const i =
      (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4;
    return 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      energy[y * width + x] =
        Math.abs(lum(x + 1, y) - lum(x - 1, y)) +
        Math.abs(lum(x, y + 1) - lum(x, y - 1)) +
        (protect ? protect[y * width + x]! * 10 : 0);
    }
  return energy;
}

/** Lowest-energy vertical seam (one x per row) by dynamic programming. */
export function findVerticalSeam(energy: Float32Array, width: number, height: number): number[] {
  const cost = new Float32Array(energy);
  const parent = new Int32Array(width * height);
  for (let y = 1; y < height; y++)
    for (let x = 0; x < width; x++) {
      let best = x;
      for (const dx of [-1, 0, 1]) {
        const px = x + dx;
        if (px >= 0 && px < width && cost[(y - 1) * width + px]! < cost[(y - 1) * width + best]!)
          best = px;
      }
      parent[y * width + x] = best;
      cost[y * width + x]! += cost[(y - 1) * width + best]!;
    }
  let x = 0;
  for (let i = 1; i < width; i++)
    if (cost[(height - 1) * width + i]! < cost[(height - 1) * width + x]!) x = i;
  const seam = new Array<number>(height);
  for (let y = height - 1; y >= 0; y--) {
    seam[y] = x;
    x = parent[y * width + x]!;
  }
  return seam;
}

export function removeVerticalSeam(src: RgbaImage, seam: number[]): RgbaImage {
  const out = makeRgba(src.width - 1, src.height);
  for (let y = 0; y < src.height; y++) {
    let ox = 0;
    for (let x = 0; x < src.width; x++) {
      if (x === seam[y]) continue;
      out.data.set(
        src.data.subarray((y * src.width + x) * 4, (y * src.width + x) * 4 + 4),
        (y * out.width + ox) * 4,
      );
      ox++;
    }
  }
  return out;
}

export function insertVerticalSeam(src: RgbaImage, seam: number[]): RgbaImage {
  const out = makeRgba(src.width + 1, src.height);
  for (let y = 0; y < src.height; y++) {
    let ox = 0;
    for (let x = 0; x < src.width; x++) {
      out.data.set(
        src.data.subarray((y * src.width + x) * 4, (y * src.width + x) * 4 + 4),
        (y * out.width + ox) * 4,
      );
      ox++;
      if (x === seam[y]) {
        const next = Math.min(src.width - 1, x + 1);
        for (let c = 0; c < 4; c++)
          out.data[(y * out.width + ox) * 4 + c] =
            (src.data[(y * src.width + x) * 4 + c]! + src.data[(y * src.width + next) * 4 + c]!) /
            2;
        ox++;
      }
    }
  }
  return out;
}

/** Content-aware scale width by removing/inserting seams. */
export function contentAwareScaleWidth(
  src: RgbaImage,
  targetWidth: number,
  protect?: Float32Array,
): RgbaImage {
  let image = src;
  let mask = protect;
  let guard = 0;
  while (image.width !== targetWidth && guard++ < 2000) {
    const seam = findVerticalSeam(seamEnergy(image, mask), image.width, image.height);
    if (image.width > targetWidth) {
      image = removeVerticalSeam(image, seam);
      if (mask) {
        const next = new Float32Array(image.width * image.height);
        for (let y = 0; y < image.height; y++) {
          let ox = 0;
          for (let x = 0; x <= image.width; x++)
            if (x !== seam[y]) next[y * image.width + ox++] = mask[y * (image.width + 1) + x]!;
        }
        mask = next;
      }
    } else {
      image = insertVerticalSeam(image, seam);
      mask = undefined;
    }
  }
  return image;
}
