/**
 * Visual regression (docs/plans/autonomy.md phase 2 item 8): scoped to
 * shell/design-system surfaces. Captures the signed-out shell at a fixed
 * viewport with chrome-headless-shell and pixel-diffs it against the
 * reviewed baseline in tests/visual/. Baselines change only through an
 * explicit reviewed update — never auto-accepted:
 *
 *   bun scripts/visual-regression.ts              compare (exit 1 on drift)
 *   bun scripts/visual-regression.ts --update --reviewed
 *
 * No new dependency: PNG decode/encode is implemented here for the
 * 8-bit non-interlaced colour types Chrome screenshots produce
 * (grey, RGB, grey+alpha, RGBA); anything else fails plainly.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

export interface PngImage {
  width: number;
  height: number;
  /** RGBA, row-major, 4 bytes per pixel. */
  data: Uint8Array;
}

export interface VisualDiff {
  width: number;
  height: number;
  changedPixels: number;
  totalPixels: number;
  changedRatio: number;
  maxChannelDelta: number;
  /** Bounding box of changed pixels, null when identical. */
  bounds: { x: number; y: number; width: number; height: number } | null;
}

export interface VisualThresholds {
  /** Per-channel delta at or below this counts as unchanged (AA noise). */
  channelTolerance: number;
  /** Fraction of changed pixels allowed before the check fails. */
  maxChangedRatio: number;
}

export const DEFAULT_THRESHOLDS: VisualThresholds = {
  channelTolerance: 8,
  maxChangedRatio: 0.02,
};

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function decodePng(bytes: Uint8Array): PngImage {
  if (bytes.length < 8 || PNG_SIGNATURE.some((v, i) => bytes[i] !== v))
    throw new Error('not a PNG file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  const idat: Uint8Array[] = [];
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? -1;
      interlace = data[12] ?? 0;
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const channels = CHANNELS[colorType];
  if (!width || !height || channels === undefined)
    throw new Error(`unsupported PNG colour type ${colorType}`);
  if (bitDepth !== 8) throw new Error(`unsupported PNG bit depth ${bitDepth} (8 only)`);
  if (interlace !== 0) throw new Error('interlaced PNG not supported');
  const raw = inflateSync(Buffer.concat(idat.map((d) => Buffer.from(d))));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) throw new Error('truncated PNG pixel data');
  const unfiltered = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const prev = y > 0 ? unfiltered.subarray((y - 1) * stride, y * stride) : null;
    const out = unfiltered.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? (out[x - channels] ?? 0) : 0;
      const up = prev ? (prev[x] ?? 0) : 0;
      const upLeft = prev && x >= channels ? (prev[x - channels] ?? 0) : 0;
      const value = row[x] ?? 0;
      out[x] =
        filter === 0
          ? value
          : filter === 1
            ? value + left
            : filter === 2
              ? value + up
              : filter === 3
                ? value + ((left + up) >> 1)
                : filter === 4
                  ? value + paeth(left, up, upLeft)
                  : (() => {
                      throw new Error(`unsupported PNG filter ${filter}`);
                    })();
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const src = i * channels;
    const dst = i * 4;
    if (channels === 1) {
      data[dst] = data[dst + 1] = data[dst + 2] = unfiltered[src] ?? 0;
      data[dst + 3] = 255;
    } else if (channels === 2) {
      data[dst] = data[dst + 1] = data[dst + 2] = unfiltered[src] ?? 0;
      data[dst + 3] = unfiltered[src + 1] ?? 255;
    } else {
      data[dst] = unfiltered[src] ?? 0;
      data[dst + 1] = unfiltered[src + 1] ?? 0;
      data[dst + 2] = unfiltered[src + 2] ?? 0;
      data[dst + 3] = channels === 4 ? (unfiltered[src + 3] ?? 255) : 255;
    }
  }
  return { width, height, data };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export function encodePng(image: PngImage): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, image.width);
  view.setUint32(4, image.height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = image.width * 4;
  const raw = new Uint8Array(image.height * (stride + 1));
  for (let y = 0; y < image.height; y++)
    raw.set(image.data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return Buffer.concat([
    Buffer.from(PNG_SIGNATURE),
    Buffer.from(chunk('IHDR', ihdr)),
    Buffer.from(chunk('IDAT', deflateSync(raw))),
    Buffer.from(chunk('IEND', new Uint8Array(0))),
  ]);
}

export function diffPng(
  baseline: PngImage,
  current: PngImage,
  thresholds: VisualThresholds = DEFAULT_THRESHOLDS,
): VisualDiff {
  if (baseline.width !== current.width || baseline.height !== current.height)
    throw new Error(
      `size mismatch: baseline ${baseline.width}x${baseline.height}, current ${current.width}x${current.height}`,
    );
  let changed = 0;
  let maxDelta = 0;
  let minX = baseline.width;
  let minY = baseline.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < baseline.height; y++) {
    for (let x = 0; x < baseline.width; x++) {
      const i = (y * baseline.width + x) * 4;
      let delta = 0;
      for (let c = 0; c < 4; c++)
        delta = Math.max(delta, Math.abs((baseline.data[i + c] ?? 0) - (current.data[i + c] ?? 0)));
      if (delta > maxDelta) maxDelta = delta;
      if (delta > thresholds.channelTolerance) {
        changed++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const total = baseline.width * baseline.height;
  return {
    width: baseline.width,
    height: baseline.height,
    changedPixels: changed,
    totalPixels: total,
    changedRatio: total ? changed / total : 0,
    maxChannelDelta: maxDelta,
    bounds:
      changed === 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}

export function evaluateVisual(
  diff: VisualDiff,
  thresholds: VisualThresholds = DEFAULT_THRESHOLDS,
): { ok: boolean; detail: string } {
  const pct = (diff.changedRatio * 100).toFixed(3);
  const allowed = (thresholds.maxChangedRatio * 100).toFixed(3);
  const ok = diff.changedRatio <= thresholds.maxChangedRatio;
  return {
    ok,
    detail: `${diff.changedPixels}/${diff.totalPixels} pixels changed (${pct}%, allowed ${allowed}%), max channel delta ${diff.maxChannelDelta}${diff.bounds ? `, bounds ${diff.bounds.x},${diff.bounds.y} ${diff.bounds.width}x${diff.bounds.height}` : ''}`,
  };
}

/** Diff visualisation: changed pixels red over a dimmed current frame. */
export function diffImage(
  baseline: PngImage,
  current: PngImage,
  thresholds: VisualThresholds = DEFAULT_THRESHOLDS,
): PngImage {
  const data = new Uint8Array(current.data.length);
  for (let i = 0; i < current.data.length; i += 4) {
    let delta = 0;
    for (let c = 0; c < 4; c++)
      delta = Math.max(delta, Math.abs((baseline.data[i + c] ?? 0) - (current.data[i + c] ?? 0)));
    if (delta > thresholds.channelTolerance) {
      data[i] = 255;
      data[i + 3] = 255;
    } else {
      const grey =
        ((current.data[i] ?? 0) + (current.data[i + 1] ?? 0) + (current.data[i + 2] ?? 0)) / 6;
      data[i] = data[i + 1] = data[i + 2] = grey;
      data[i + 3] = 255;
    }
  }
  return { width: current.width, height: current.height, data };
}

/** Fraction of pixels sharing the most common colour; ~1 = blank frame. */
export function dominantColourRatio(image: PngImage): number {
  const counts = new Map<number, number>();
  let best = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    const key =
      ((image.data[i] ?? 0) << 24) |
      ((image.data[i + 1] ?? 0) << 16) |
      ((image.data[i + 2] ?? 0) << 8) |
      (image.data[i + 3] ?? 0);
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (count > best) best = count;
  }
  const total = image.width * image.height;
  return total ? best / total : 1;
}

export const VISUAL_SURFACES = [
  {
    id: 'shell-signed-out',
    urlPath: '/',
    width: 1600,
    height: 1000,
    baseline: 'tests/visual/shell-signed-out.png',
  },
] as const;

async function capture(surface: (typeof VISUAL_SURFACES)[number], out: string): Promise<void> {
  const { globSync } = await import('node:fs');
  const chrome = globSync(
    'chrome-headless-shell/*/chrome-headless-shell-linux64/chrome-headless-shell',
    { cwd: path.join(process.env.HOME ?? '', 'workspace/tools/pwtest') },
  )[0];
  if (!chrome) throw new Error('chrome-headless-shell not found in ~/workspace/tools/pwtest');
  const base = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173';
  const proc = Bun.spawn(
    [
      path.join(process.env.HOME ?? '', 'workspace/tools/pwtest', chrome),
      '--headless',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-prefers-reduced-motion',
      `--window-size=${surface.width},${surface.height}`,
      '--virtual-time-budget=15000',
      `--screenshot=${out}`,
      new URL(surface.urlPath, base).toString(),
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const code = await Promise.race([
    proc.exited,
    Bun.sleep(90_000).then(() => {
      proc.kill();
      return -1;
    }),
  ]);
  if (code === -1) throw new Error('screenshot timed out after 90s (dev server busy?)');
  if (code !== 0 || !existsSync(out))
    throw new Error(`screenshot failed (exit ${code}): ${await new Response(proc.stderr).text()}`);
}

if (import.meta.main) {
  const update = process.argv.includes('--update');
  const reviewed = process.argv.includes('--reviewed');
  if (update && !reviewed) {
    console.error(
      'visual-regression: baseline updates are reviewed changes only — re-run with --update --reviewed after inspecting the diff',
    );
    process.exit(2);
  }
  let failures = 0;
  for (const surface of VISUAL_SURFACES) {
    const currentPath = path.join('tests/visual', `${surface.id}.current.png`);
    mkdirSync(path.dirname(currentPath), { recursive: true });
    await capture(surface, currentPath);
    const current = decodePng(readFileSync(currentPath));
    if (update) {
      if (dominantColourRatio(current) > 0.995) {
        console.error(
          `visual-regression: refusing blank baseline for ${surface.id} — frame is near-uniform (client down or still loading); fix the client, inspect ${currentPath}, retry`,
        );
        failures++;
        continue;
      }
      writeFileSync(surface.baseline, encodePng(current));
      console.log(
        `visual-regression: baseline updated (reviewed) ${surface.baseline} ${current.width}x${current.height}`,
      );
      continue;
    }
    if (!existsSync(surface.baseline)) {
      console.error(
        `visual-regression: FAIL ${surface.id} — no baseline at ${surface.baseline}; capture, inspect ${currentPath}, then --update --reviewed`,
      );
      failures++;
      continue;
    }
    const baseline = decodePng(readFileSync(surface.baseline));
    const diff = diffPng(baseline, current);
    const verdict = evaluateVisual(diff);
    if (!verdict.ok) {
      const diffPath = path.join('tests/visual', `${surface.id}.diff.png`);
      writeFileSync(diffPath, encodePng(diffImage(baseline, current)));
      console.error(
        `visual-regression: FAIL ${surface.id} — ${verdict.detail}; see ${currentPath} and ${diffPath}`,
      );
      failures++;
    } else {
      console.log(`visual-regression: ok ${surface.id} — ${verdict.detail}`);
    }
  }
  process.exit(failures ? 1 : 0);
}
