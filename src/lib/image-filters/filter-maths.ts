/**
 * Image slice 38 (§53): pure filter maths over RGBA buffers.
 * Server-side processing of record; client only renders results.
 * Alpha is preserved by every filter except Offset transparent mode.
 */
export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export const clamp255 = (v: number) => Math.max(0, Math.min(255, v));
export const clampRadius = (r: number) => Math.max(0, Math.min(250, Math.round(r)));

export function makeImage(width: number, height: number, fill = 0): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fill;
    data[i * 4 + 1] = fill;
    data[i * 4 + 2] = fill;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

export function cloneImage(img: RgbaImage): RgbaImage {
  return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
}

const px = (img: RgbaImage, x: number, y: number) => {
  const cx = Math.max(0, Math.min(img.width - 1, x));
  const cy = Math.max(0, Math.min(img.height - 1, y));
  const i = (cy * img.width + cx) * 4;
  return [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!, img.data[i + 3]!] as const;
};

function mapPixels(
  img: RgbaImage,
  fn: (r: number, g: number, b: number, x: number, y: number) => [number, number, number],
): RgbaImage {
  const out = cloneImage(img);
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const [r, g, b] = fn(img.data[i]!, img.data[i + 1]!, img.data[i + 2]!, x, y);
      out.data[i] = clamp255(r);
      out.data[i + 1] = clamp255(g);
      out.data[i + 2] = clamp255(b);
    }
  return out;
}

/** Deterministic RNG so noise/render filters are reproducible. */
export function seededRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function convolve(img: RgbaImage, kernel: number[][], scale = 1, offset = 0): RgbaImage {
  const size = kernel.length;
  const half = Math.floor(size / 2);
  const kernelSum = kernel.flat().reduce((a, b) => a + b, 0);
  const divisor = scale !== 1 ? scale : kernelSum !== 0 ? kernelSum : 1;
  return mapPixels(img, (_r, _g, _b, x, y) => {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let ky = 0; ky < size; ky++)
      for (let kx = 0; kx < size; kx++) {
        const w = kernel[ky]![kx]!;
        if (!w) continue;
        const [pr, pg, pb] = px(img, x + kx - half, y + ky - half);
        r += pr * w;
        g += pg * w;
        b += pb * w;
      }
    return [r / divisor + offset, g / divisor + offset, b / divisor + offset];
  });
}

export function averageFilter(img: RgbaImage): RgbaImage {
  let r = 0;
  let g = 0;
  let b = 0;
  const n = img.width * img.height;
  for (let i = 0; i < n; i++) {
    r += img.data[i * 4]!;
    g += img.data[i * 4 + 1]!;
    b += img.data[i * 4 + 2]!;
  }
  return mapPixels(img, () => [r / n, g / n, b / n]);
}

export function boxBlur(img: RgbaImage, radius: number): RgbaImage {
  const r = clampRadius(radius);
  if (r === 0) return cloneImage(img);
  const size = r * 2 + 1;
  return convolve(
    img,
    Array.from({ length: size }, () => Array(size).fill(1)),
  );
}

export function gaussianKernel(radius: number): number[] {
  const r = Math.max(1, clampRadius(radius));
  const sigma = r / 2;
  const weights: number[] = [];
  for (let i = -r; i <= r; i++) weights.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / sum);
}

export function gaussianBlur(img: RgbaImage, radius: number): RgbaImage {
  const weights = gaussianKernel(radius);
  const horizontal = convolve(img, [weights]);
  return convolve(
    horizontal,
    weights.map((w) => [w]),
  );
}

export const blurFilter = (img: RgbaImage) => boxBlur(img, 1);
export const blurMoreFilter = (img: RgbaImage) => boxBlur(boxBlur(img, 1), 1);

export function motionBlur(img: RgbaImage, angleDeg: number, distance: number): RgbaImage {
  const steps = Math.max(1, Math.min(250, Math.round(distance)));
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  return mapPixels(img, (_r, _g, _b, x, y) => {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let s = -steps; s <= steps; s++) {
      const [pr, pg, pb] = px(img, Math.round(x + dx * s), Math.round(y + dy * s));
      r += pr;
      g += pg;
      b += pb;
    }
    const n = steps * 2 + 1;
    return [r / n, g / n, b / n];
  });
}

export function radialBlur(img: RgbaImage, amount: number, mode: 'spin' | 'zoom'): RgbaImage {
  const cx = img.width / 2;
  const cy = img.height / 2;
  const steps = 8;
  return mapPixels(img, (_r, _g, _b, x, y) => {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let s = 0; s < steps; s++) {
      const t = (s / (steps - 1) - 0.5) * (amount / 100);
      let sx: number;
      let sy: number;
      if (mode === 'zoom') {
        sx = cx + (x - cx) * (1 + t * 0.2);
        sy = cy + (y - cy) * (1 + t * 0.2);
      } else {
        const angle = t * 0.3;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        sx = cx + (x - cx) * cos - (y - cy) * sin;
        sy = cy + (x - cx) * sin + (y - cy) * cos;
      }
      const [pr, pg, pb] = px(img, Math.round(sx), Math.round(sy));
      r += pr;
      g += pg;
      b += pb;
    }
    return [r / steps, g / steps, b / steps];
  });
}

/** Surface/Smart blur: bilateral — neighbours beyond threshold excluded. */
export function surfaceBlur(img: RgbaImage, radius: number, threshold: number): RgbaImage {
  const r = clampRadius(radius);
  return mapPixels(img, (cr, cg, cb, x, y) => {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const [pr, pg, pb] = px(img, x + dx, y + dy);
        if (Math.abs(pr - cr) + Math.abs(pg - cg) + Math.abs(pb - cb) <= threshold * 3) {
          rSum += pr;
          gSum += pg;
          bSum += pb;
          count++;
        }
      }
    return count ? [rSum / count, gSum / count, bSum / count] : [cr, cg, cb];
  });
}

function remap(img: RgbaImage, fn: (x: number, y: number) => [number, number]): RgbaImage {
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const [sx, sy] = fn(x, y);
    const [r, g, b] = px(img, Math.round(sx), Math.round(sy));
    return [r, g, b];
  });
}

export function pinchFilter(img: RgbaImage, amount: number): RgbaImage {
  const cx = img.width / 2;
  const cy = img.height / 2;
  const maxR = Math.hypot(cx, cy) || 1;
  return remap(img, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy) / maxR;
    const factor = 1 + (amount / 100) * (1 - dist) * dist * 2;
    return [cx + dx * factor, cy + dy * factor];
  });
}

export const spherizeFilter = (img: RgbaImage, amount: number) => pinchFilter(img, -amount);

export function twirlFilter(img: RgbaImage, angleDeg: number): RgbaImage {
  const cx = img.width / 2;
  const cy = img.height / 2;
  const maxR = Math.hypot(cx, cy) || 1;
  return remap(img, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const falloff = Math.max(0, 1 - Math.hypot(dx, dy) / maxR);
    const angle = ((angleDeg * Math.PI) / 180) * falloff;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
  });
}

export function rippleFilter(img: RgbaImage, amount: number, wavelength: number): RgbaImage {
  return remap(img, (x, y) => [
    x + Math.sin((y / Math.max(1, wavelength)) * Math.PI * 2) * amount,
    y + Math.cos((x / Math.max(1, wavelength)) * Math.PI * 2) * amount,
  ]);
}

export function zigzagFilter(img: RgbaImage, amount: number, ridges: number): RgbaImage {
  const cx = img.width / 2;
  const cy = img.height / 2;
  return remap(img, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const shift = Math.sin(dist / Math.max(1, ridges)) * amount;
    return [x + (dx / dist) * shift, y + (dy / dist) * shift];
  });
}

export function polarCoordinates(
  img: RgbaImage,
  mode: 'rect-to-polar' | 'polar-to-rect',
): RgbaImage {
  const cx = img.width / 2;
  const cy = img.height / 2;
  const maxR = Math.min(cx, cy) || 1;
  return remap(img, (x, y) => {
    if (mode === 'rect-to-polar') {
      const angle = (x / img.width) * Math.PI * 2;
      const radius = (y / img.height) * maxR;
      return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
    }
    const dx = x - cx;
    const dy = y - cy;
    const angle = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
    return [(angle / (Math.PI * 2)) * img.width, (Math.hypot(dx, dy) / maxR) * img.height];
  });
}

export function shearFilter(img: RgbaImage, curve: number[]): RgbaImage {
  return remap(img, (x, y) => {
    const t = img.height <= 1 ? 0 : y / (img.height - 1);
    const idx = Math.min(curve.length - 1, Math.floor(t * curve.length));
    return [x + (curve[idx] ?? 0), y];
  });
}

export function waveFilter(
  img: RgbaImage,
  generators: number,
  wavelength: number,
  amplitude: number,
): RgbaImage {
  return remap(img, (x, y) => {
    let sx = x;
    let sy = y;
    for (let g = 1; g <= Math.max(1, generators); g++) {
      sx += Math.sin((y / Math.max(1, wavelength)) * Math.PI * 2 * g) * (amplitude / g);
      sy += Math.cos((x / Math.max(1, wavelength)) * Math.PI * 2 * g) * (amplitude / g);
    }
    return [sx, sy];
  });
}

export function addNoise(
  img: RgbaImage,
  amount: number,
  distribution: 'gaussian' | 'uniform',
  monochromatic: boolean,
  seed = 1,
): RgbaImage {
  const rand = seededRandom(seed);
  const sample = () => {
    if (distribution === 'uniform') return (rand() * 2 - 1) * amount;
    // Box-Muller gaussian, sigma = amount/2.
    const u = Math.max(1e-9, rand());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()) * (amount / 2);
  };
  return mapPixels(img, (r, g, b) => {
    if (monochromatic) {
      const n = sample();
      return [r + n, g + n, b + n];
    }
    return [r + sample(), g + sample(), b + sample()];
  });
}

function neighbourhood(img: RgbaImage, x: number, y: number, r: number) {
  const values: [number[], number[], number[]] = [[], [], []];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const [pr, pg, pb] = px(img, x + dx, y + dy);
      values[0].push(pr);
      values[1].push(pg);
      values[2].push(pb);
    }
  return values;
}

export function medianFilter(img: RgbaImage, radius: number): RgbaImage {
  const r = clampRadius(radius);
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const channels = neighbourhood(img, x, y, r);
    return channels.map((values) => {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)]!;
    }) as [number, number, number];
  });
}

/** Dust & Scratches / Despeckle: median only where it differs enough. */
export function dustScratches(img: RgbaImage, radius: number, threshold: number): RgbaImage {
  const median = medianFilter(img, radius);
  return mapPixels(img, (r, g, b, x, y) => {
    const [mr, mg, mb] = px(median, x, y);
    return Math.abs(mr - r) + Math.abs(mg - g) + Math.abs(mb - b) > threshold * 3
      ? [mr, mg, mb]
      : [r, g, b];
  });
}

export function mosaicFilter(img: RgbaImage, cellSize: number): RgbaImage {
  const cell = Math.max(1, Math.round(cellSize));
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const x0 = Math.floor(x / cell) * cell;
    const y0 = Math.floor(y / cell) * cell;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let yy = y0; yy < Math.min(img.height, y0 + cell); yy++)
      for (let xx = x0; xx < Math.min(img.width, x0 + cell); xx++) {
        const [pr, pg, pb] = px(img, xx, yy);
        r += pr;
        g += pg;
        b += pb;
        n++;
      }
    return [r / n, g / n, b / n];
  });
}

export function crystallizeFilter(img: RgbaImage, cellSize: number, seed = 1): RgbaImage {
  const rand = seededRandom(seed);
  const cell = Math.max(2, Math.round(cellSize));
  const sites: { x: number; y: number; colour: readonly number[] }[] = [];
  for (let y = 0; y < img.height; y += cell)
    for (let x = 0; x < img.width; x += cell) {
      const sx = Math.min(img.width - 1, x + Math.floor(rand() * cell));
      const sy = Math.min(img.height - 1, y + Math.floor(rand() * cell));
      sites.push({ x: sx, y: sy, colour: px(img, sx, sy) });
    }
  return mapPixels(img, (_r, _g, _b, x, y) => {
    let best = sites[0]!;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const site of sites) {
      const d = (site.x - x) ** 2 + (site.y - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = site;
      }
    }
    return [best.colour[0]!, best.colour[1]!, best.colour[2]!];
  });
}

export function pointillizeFilter(img: RgbaImage, cellSize: number, paper = 255): RgbaImage {
  const cell = Math.max(2, Math.round(cellSize));
  const mosaic = mosaicFilter(img, cell);
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const cx = Math.floor(x / cell) * cell + cell / 2;
    const cy = Math.floor(y / cell) * cell + cell / 2;
    if (Math.hypot(x - cx, y - cy) > cell / 2) return [paper, paper, paper];
    const [r, g, b] = px(mosaic, x, y);
    return [r, g, b];
  });
}

export function colourHalftone(img: RgbaImage, radius: number): RgbaImage {
  const cell = Math.max(2, Math.round(radius));
  return mapPixels(img, (r, g, b, x, y) => {
    const lum = (r + g + b) / 3 / 255;
    const cx = (Math.floor(x / cell) + 0.5) * cell;
    const cy = (Math.floor(y / cell) + 0.5) * cell;
    const dotRadius = (cell / 2) * Math.sqrt(1 - lum);
    return Math.hypot(x - cx, y - cy) <= dotRadius ? [r, g, b] : [255, 255, 255];
  });
}

function valueNoise(seed: number, scale: number) {
  const rand = seededRandom(seed);
  const grid = new Map<string, number>();
  const at = (gx: number, gy: number) => {
    const key = `${gx},${gy}`;
    if (!grid.has(key)) grid.set(key, rand());
    return grid.get(key)!;
  };
  return (x: number, y: number) => {
    const fx = x / scale;
    const fy = y / scale;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * smooth(tx);
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * smooth(tx);
    return top + (bottom - top) * smooth(ty);
  };
}

export function cloudsFilter(
  img: RgbaImage,
  foreground: [number, number, number],
  background: [number, number, number],
  seed = 1,
  difference = false,
): RgbaImage {
  const octaves = [valueNoise(seed, 32), valueNoise(seed + 7, 16), valueNoise(seed + 13, 8)];
  return mapPixels(img, (r, g, b, x, y) => {
    const t = octaves[0]!(x, y) * 0.5 + octaves[1]!(x, y) * 0.3 + octaves[2]!(x, y) * 0.2;
    const cloud: [number, number, number] = [
      background[0] + (foreground[0] - background[0]) * t,
      background[1] + (foreground[1] - background[1]) * t,
      background[2] + (foreground[2] - background[2]) * t,
    ];
    return difference
      ? [Math.abs(r - cloud[0]), Math.abs(g - cloud[1]), Math.abs(b - cloud[2])]
      : cloud;
  });
}

export function fibersFilter(
  img: RgbaImage,
  variance: number,
  strength: number,
  seed = 1,
): RgbaImage {
  const noise = valueNoise(seed, Math.max(1, 16 - strength));
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const v = noise(x, y * 0.05) * variance + (255 - variance) / 2;
    return [v, v, v];
  });
}

export function lensFlare(img: RgbaImage, brightness: number, cx: number, cy: number): RgbaImage {
  const maxR = Math.hypot(img.width, img.height) / 2 || 1;
  return mapPixels(img, (r, g, b, x, y) => {
    const dist = Math.hypot(x - cx, y - cy) / maxR;
    const glow = Math.max(0, 1 - dist) ** 2 * brightness;
    const ring = Math.max(0, 1 - Math.abs(dist - 0.35) * 8) * brightness * 0.3;
    const add = glow + ring;
    return [r + add, g + add * 0.95, b + add * 0.85];
  });
}

export const sharpenFilter = (img: RgbaImage) =>
  convolve(img, [
    [0, -1, 0],
    [-1, 5, -1],
    [0, -1, 0],
  ]);

export const sharpenMoreFilter = (img: RgbaImage) =>
  convolve(img, [
    [-1, -1, -1],
    [-1, 9, -1],
    [-1, -1, -1],
  ]);

export function sharpenEdges(img: RgbaImage): RgbaImage {
  const sharpened = sharpenFilter(img);
  const edges = findEdges(img);
  return mapPixels(img, (r, g, b, x, y) => {
    const [er] = px(edges, x, y);
    if (255 - er < 24) return [r, g, b];
    const [sr, sg, sb] = px(sharpened, x, y);
    return [sr, sg, sb];
  });
}

export function unsharpMask(
  img: RgbaImage,
  amount: number,
  radius: number,
  threshold: number,
): RgbaImage {
  const blurred = gaussianBlur(img, radius);
  return mapPixels(img, (r, g, b, x, y) => {
    const [br, bg, bb] = px(blurred, x, y);
    const apply = (v: number, blur: number) =>
      Math.abs(v - blur) <= threshold ? v : v + (v - blur) * (amount / 100);
    return [apply(r, br), apply(g, bg), apply(b, bb)];
  });
}

export const embossFilter = (img: RgbaImage, angleDeg = 135, amount = 100) => {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.round(Math.cos(rad));
  const dy = Math.round(Math.sin(rad));
  const kernel = [
    [0, 0, 0],
    [0, 1, 0],
    [0, 0, 0],
  ];
  kernel[1 + dy]![1 + dx] = -1;
  kernel[1 - dy]![1 - dx] = 1;
  const grey = mapPixels(img, (r, g, b) => {
    const v = (r + g + b) / 3;
    return [v, v, v];
  });
  return convolve(grey, kernel, 1, 128 * (amount / 100));
};

export function findEdges(img: RgbaImage): RgbaImage {
  const grey = mapPixels(img, (r, g, b) => {
    const v = (r + g + b) / 3;
    return [v, v, v];
  });
  const sobelX = convolve(grey, [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1],
  ]);
  const sobelY = convolve(grey, [
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1],
  ]);
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const [gx] = px(sobelX, x, y);
    const [gy] = px(sobelY, x, y);
    const magnitude = Math.min(255, Math.hypot(gx, gy));
    const v = 255 - magnitude;
    return [v, v, v];
  });
}

export const solarizeFilter = (img: RgbaImage, threshold = 128) =>
  mapPixels(img, (r, g, b) => [
    r > threshold ? 255 - r : r,
    g > threshold ? 255 - g : g,
    b > threshold ? 255 - b : b,
  ]);

export function diffuseFilter(img: RgbaImage, seed = 1): RgbaImage {
  const rand = seededRandom(seed);
  return mapPixels(img, (_r, _g, _b, x, y) => {
    const dx = Math.floor(rand() * 3) - 1;
    const dy = Math.floor(rand() * 3) - 1;
    const [r, g, b] = px(img, x + dx, y + dy);
    return [r, g, b];
  });
}

export function tilesFilter(img: RgbaImage, tileSize: number, offset: number): RgbaImage {
  const tile = Math.max(1, Math.round(tileSize));
  return remap(img, (x, y) => {
    const row = Math.floor(y / tile);
    return [x + (row % 2 ? offset : 0), y];
  });
}

export function windFilter(img: RgbaImage, strength: number): RgbaImage {
  return mapPixels(img, (r, g, b, x, y) => {
    const [lr, lg, lb] = px(img, x - Math.max(1, Math.round(strength)), y);
    const lum = (r + g + b) / 3;
    const leftLum = (lr + lg + lb) / 3;
    return leftLum > lum ? [(r + lr) / 2, (g + lg) / 2, (b + lb) / 2] : [r, g, b];
  });
}

export function traceContour(img: RgbaImage, level: number): RgbaImage {
  return mapPixels(img, (r, g, b, x, y) => {
    const lum = (r + g + b) / 3;
    const [rr, rg, rb] = px(img, x + 1, y);
    const rightLum = (rr + rg + rb) / 3;
    const crosses = (lum - level) * (rightLum - level) < 0;
    return crosses ? [0, 0, 0] : [255, 255, 255];
  });
}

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

const blendChannel = (base: number, filtered: number, mode: SmartFilterEntry['blendMode']) => {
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
