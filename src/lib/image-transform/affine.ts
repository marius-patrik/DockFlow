/**
 * Image slice 32 (§47): pure affine transform engine.
 * Matrix [a c e; b d f] maps (x,y) -> (a x + c y + e, b x + d y + f).
 * Resampling is inverse-mapped over straight-alpha RGBA floats.
 */
import { makeRgba, type RgbaImage } from '../image-layers/blend-maths';

export interface AffineMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}
export interface Point {
  x: number;
  y: number;
}

export const identityMatrix = (): AffineMatrix => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });

/** compose(m, n) applies n first, then m. */
export function composeMatrix(m: AffineMatrix, n: AffineMatrix): AffineMatrix {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}

export function invertMatrix(m: AffineMatrix): AffineMatrix | null {
  const det = m.a * m.d - m.b * m.c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  return {
    a: m.d / det,
    b: -m.b / det,
    c: -m.c / det,
    d: m.a / det,
    e: (m.c * m.f - m.d * m.e) / det,
    f: (m.b * m.e - m.a * m.f) / det,
  };
}

export const applyMatrix = (m: AffineMatrix, p: Point): Point => ({
  x: m.a * p.x + m.c * p.y + m.e,
  y: m.b * p.x + m.d * p.y + m.f,
});

const about = (anchor: Point, m: AffineMatrix): AffineMatrix =>
  composeMatrix(
    { ...identityMatrix(), e: anchor.x, f: anchor.y },
    composeMatrix(m, { ...identityMatrix(), e: -anchor.x, f: -anchor.y }),
  );

export const translateMatrix = (dx: number, dy: number): AffineMatrix => ({
  ...identityMatrix(),
  e: dx,
  f: dy,
});
export const scaleMatrix = (sx: number, sy: number, anchor: Point = { x: 0, y: 0 }) =>
  about(anchor, { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 });
export function rotateMatrix(degrees: number, anchor: Point = { x: 0, y: 0 }) {
  const r = (degrees * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return about(anchor, { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 });
}
export const skewMatrix = (xDegrees: number, yDegrees: number, anchor: Point = { x: 0, y: 0 }) =>
  about(anchor, {
    a: 1,
    b: Math.tan((yDegrees * Math.PI) / 180),
    c: Math.tan((xDegrees * Math.PI) / 180),
    d: 1,
    e: 0,
    f: 0,
  });
export const flipMatrix = (horizontal: boolean, width: number, height: number): AffineMatrix =>
  horizontal
    ? { a: -1, b: 0, c: 0, d: 1, e: width - 1, f: 0 }
    : { a: 1, b: 0, c: 0, d: -1, e: 0, f: height - 1 };

/** 9-point reference anchor inside a width×height box (index 0..8, row-major). */
export function referenceAnchor(index: number, width: number, height: number): Point {
  const col = ((index % 3) + 3) % 3;
  const row = Math.min(2, Math.max(0, Math.floor(index / 3)));
  return { x: (col / 2) * (width - 1), y: (row / 2) * (height - 1) };
}

/** Decompose to Free Transform numeric fields (scale %, angle, skew). */
export function decomposeMatrix(m: AffineMatrix) {
  const scaleX = Math.hypot(m.a, m.b);
  const angle = (Math.atan2(m.b, m.a) * 180) / Math.PI;
  const det = m.a * m.d - m.b * m.c;
  const scaleY = scaleX === 0 ? 0 : det / scaleX;
  const skewX = scaleX === 0 ? 0 : (Math.atan2(m.a * m.c + m.b * m.d, det) * 180) / Math.PI;
  return {
    widthPercent: scaleX * 100,
    heightPercent: scaleY * 100,
    angleDegrees: angle,
    skewXDegrees: skewX,
    x: m.e,
    y: m.f,
    flipped: det < 0,
  };
}

export function transformedBounds(m: AffineMatrix, width: number, height: number) {
  const corners = [
    applyMatrix(m, { x: 0, y: 0 }),
    applyMatrix(m, { x: width - 1, y: 0 }),
    applyMatrix(m, { x: 0, y: height - 1 }),
    applyMatrix(m, { x: width - 1, y: height - 1 }),
  ];
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    minX,
    minY,
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
    width: Math.max(...xs) - minX + 1,
    height: Math.max(...ys) - minY + 1,
  };
}

/** Repeat transform: matrices for copy i (1..count), step offset each. */
export function repeatMatrices(m: AffineMatrix, count: number, step: Point): AffineMatrix[] {
  const out: AffineMatrix[] = [];
  let current = identityMatrix();
  for (let i = 0; i < Math.max(0, Math.min(500, count)); i++) {
    current = composeMatrix(translateMatrix(step.x, step.y), composeMatrix(m, current));
    out.push(current);
  }
  return out;
}

export type ResampleKernel = 'nearest' | 'bilinear' | 'bicubic';
export const RESAMPLE_KERNELS: ResampleKernel[] = ['nearest', 'bilinear', 'bicubic'];

function sampleNearest(src: RgbaImage, x: number, y: number, out: Float32Array, o: number) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) return;
  const i = (sy * src.width + sx) * 4;
  for (let c = 0; c < 4; c++) out[o + c] = src.data[i + c]!;
}

function sampleBilinear(src: RgbaImage, x: number, y: number, out: Float32Array, o: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  for (let c = 0; c < 4; c++) {
    let v = 0;
    for (const [dx, dy, w] of [
      [0, 0, (1 - fx) * (1 - fy)],
      [1, 0, fx * (1 - fy)],
      [0, 1, (1 - fx) * fy],
      [1, 1, fx * fy],
    ] as const) {
      const sx = x0 + dx;
      const sy = y0 + dy;
      if (sx >= 0 && sy >= 0 && sx < src.width && sy < src.height)
        v += src.data[(sy * src.width + sx) * 4 + c]! * w;
    }
    out[o + c] = v;
  }
}

const catmullRom = (t: number) => {
  const a = Math.abs(t);
  if (a <= 1) return 1.5 * a ** 3 - 2.5 * a ** 2 + 1;
  if (a < 2) return -0.5 * a ** 3 + 2.5 * a ** 2 - 4 * a + 2;
  return 0;
};

function sampleBicubic(src: RgbaImage, x: number, y: number, out: Float32Array, o: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  for (let c = 0; c < 4; c++) {
    let v = 0;
    for (let dy = -1; dy <= 2; dy++)
      for (let dx = -1; dx <= 2; dx++) {
        const sx = Math.min(src.width - 1, Math.max(0, x0 + dx));
        const sy = Math.min(src.height - 1, Math.max(0, y0 + dy));
        v +=
          src.data[(sy * src.width + sx) * 4 + c]! *
          catmullRom(x - (x0 + dx)) *
          catmullRom(y - (y0 + dy));
      }
    out[o + c] = Math.min(1, Math.max(0, v));
  }
}

export function sampleImage(
  src: RgbaImage,
  x: number,
  y: number,
  kernel: ResampleKernel,
  out: Float32Array,
  offset: number,
) {
  if (kernel === 'nearest') sampleNearest(src, x, y, out, offset);
  else if (kernel === 'bilinear') sampleBilinear(src, x, y, out, offset);
  else sampleBicubic(src, x, y, out, offset);
}

/** Inverse-mapped affine resample into a width×height canvas. */
export function transformImage(
  src: RgbaImage,
  matrix: AffineMatrix,
  width = src.width,
  height = src.height,
  kernel: ResampleKernel = 'bilinear',
): RgbaImage {
  const out = makeRgba(width, height);
  const inverse = invertMatrix(matrix);
  if (!inverse) return out;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = applyMatrix(inverse, { x, y });
      sampleImage(src, p.x, p.y, kernel, out.data, (y * width + x) * 4);
    }
  return out;
}
