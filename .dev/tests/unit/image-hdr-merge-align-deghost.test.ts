import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import { floatTiffPixels } from '../../../packages/server/src/image-hdr';
import { hdrAlignShift, mergeHdrLayers } from '../../../packages/server/src/image-merge';

const W = 96;
const H = 72;

/** Deterministic textured scene radiance in 0.05..0.6 (linear). */
function scene(x: number, y: number): number {
  const block = ((x >> 3) * 7 + (y >> 3) * 13) % 9;
  return 0.05 + block * 0.06 + ((x * 31 + y * 17) % 7) * 0.008;
}

/**
 * Render the scene as a bracket frame: content shifted by (shiftX,
 * shiftY) px, exposed at `ev`, gamma-encoded to 8-bit. `ghost` paints a
 * bright moved object over a rectangle in scene coordinates.
 */
function frame(ev: number, shiftX = 0, shiftY = 0, ghost = false): Buffer {
  const data = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const sx = x - shiftX;
      const sy = y - shiftY;
      let radiance = sx < 0 || sy < 0 || sx >= W || sy >= H ? 0.1 : scene(sx, sy);
      if (ghost && sx >= 40 && sx < 56 && sy >= 28 && sy < 44) radiance = 0.9;
      const encoded = Math.round(Math.max(0, Math.min(1, (radiance * 2 ** ev) ** (1 / 2.2))) * 255);
      const i = (y * W + x) * 4;
      data[i] = encoded;
      data[i + 1] = encoded;
      data[i + 2] = encoded;
      data[i + 3] = 255;
    }
  return data;
}

async function layer(id: string, data: Buffer, width = W, height = H) {
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  return {
    id,
    name: id,
    visible: true,
    opacity: 1,
    blendMode: 'normal' as const,
    pngBase64: png.toString('base64'),
  };
}

function masterAt(result: { floatTiffBase64: string }, x: number, y: number): number {
  const pixels = floatTiffPixels(Buffer.from(result.floatTiffBase64, 'base64'));
  if (!pixels) throw new Error('float master did not decode');
  return pixels.rgba[(y * W + x) * 4]!;
}

describe('HDR bracket alignment', () => {
  test('median-threshold alignment registers a shifted frame across a 4 EV gap', () => {
    const reference = frame(0);
    const shiftedBright = frame(2, 5, -3);
    const shiftedDark = frame(-2, -4, 6);
    const bright = hdrAlignShift(reference, shiftedBright, W, H, 24);
    expect(Math.abs(bright.dx - 5)).toBeLessThan(0.6);
    expect(Math.abs(bright.dy + 3)).toBeLessThan(0.6);
    expect(bright.error).toBeLessThan(0.05);
    const dark = hdrAlignShift(reference, shiftedDark, W, H, 24);
    expect(Math.abs(dark.dx + 4)).toBeLessThan(0.6);
    expect(Math.abs(dark.dy - 6)).toBeLessThan(0.6);
  });

  test('merge aligns shifted brackets and reports the reference frame', async () => {
    const layers = [
      await layer('dark', frame(-2, -4, 6)),
      await layer('mid', frame(0)),
      await layer('bright', frame(2, 5, -3)),
    ];
    const merged = await mergeHdrLayers(layers, { exposuresEv: [-2, 0, 2] });
    expect(merged.referenceIndex).toBe(1);
    expect(Math.abs(merged.shifts[0]!.dx + 4)).toBeLessThan(0.6);
    expect(Math.abs(merged.shifts[2]!.dx - 5)).toBeLessThan(0.6);
    // Interior radiance tracks the scene, not a shifted copy of it.
    const expected = scene(20, 20);
    expect(Math.abs(Math.log2(masterAt(merged, 20, 20) / expected))).toBeLessThan(0.35);
  });

  test('align off keeps zero shifts', async () => {
    const layers = [await layer('a', frame(-1, 4, 0)), await layer('b', frame(1))];
    const merged = await mergeHdrLayers(layers, { exposuresEv: [-1, 1], align: false });
    expect(merged.shifts).toEqual([
      { dx: 0, dy: 0 },
      { dx: 0, dy: 0 },
    ]);
  });
});

describe('HDR ghost removal', () => {
  test('a moved object in a non-reference frame is suppressed to the reference', async () => {
    const layers = [
      await layer('dark-ghost', frame(-2, 0, 0, true)),
      await layer('mid', frame(0)),
      await layer('bright', frame(1)),
    ];
    const ghostScene = scene(48, 36);
    const cleaned = await mergeHdrLayers(layers, { exposuresEv: [-2, 0, 1] });
    expect(cleaned.ghostFraction).toBeGreaterThan(0.01);
    expect(Math.abs(Math.log2(masterAt(cleaned, 48, 36) / ghostScene))).toBeLessThan(0.4);

    const kept = await mergeHdrLayers(layers, {
      exposuresEv: [-2, 0, 1],
      deghost: false,
    });
    expect(kept.ghostFraction).toBe(0);
    expect(masterAt(kept, 48, 36)).toBeGreaterThan(masterAt(cleaned, 48, 36) * 1.5);

    const half = await mergeHdrLayers(layers, {
      exposuresEv: [-2, 0, 1],
      deghostAmount: 0,
    });
    expect(masterAt(half, 48, 36)).toBeGreaterThan(masterAt(cleaned, 48, 36) * 1.5);
  });

  test('the deghost reference is selectable and kept where frames disagree', async () => {
    const layers = [
      await layer('ghost-ref', frame(0, 0, 0, true)),
      await layer('mid', frame(0)),
      await layer('bright', frame(1)),
    ];
    const merged = await mergeHdrLayers(layers, {
      exposuresEv: [0, 0, 1],
      deghostReferenceIndex: 0,
    });
    expect(merged.referenceIndex).toBe(0);
    // The reference holds the object, so the merged radiance keeps it.
    expect(masterAt(merged, 48, 36)).toBeGreaterThan(0.5);
  });

  test('mismatched sizes, exposure counts and reference index refuse plainly', async () => {
    const a = await layer('a', frame(0));
    const small = await layer('small', Buffer.alloc(8 * 8 * 4, 128), 8, 8);
    await expect(mergeHdrLayers([a, small])).rejects.toThrow('must share one size');
    await expect(mergeHdrLayers([a, a], { exposuresEv: [0] })).rejects.toThrow('must match layers');
    await expect(
      mergeHdrLayers([a, a], { exposuresEv: [0, 1], deghostReferenceIndex: 5 }),
    ).rejects.toThrow('outside the 2 layers');
  });
});
