import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import {
  alignShift,
  focusStackLayers,
  importRawImage,
  mergeHdrLayers,
  photomergeLayers,
  stackStatisticsLayers,
} from '../../../packages/server/src/image-merge';

async function solidLayer(id: string, value: number, width = 32, height = 32) {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }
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

describe('image-merge helpers', () => {
  test('alignShift finds zero shift for identical frames', () => {
    const frame = Buffer.alloc(16 * 16 * 4);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const i = (y * 16 + x) * 4;
        frame[i] = x * 16;
        frame[i + 1] = y * 16;
        frame[i + 2] = (x + y) * 8;
        frame[i + 3] = 255;
      }
    expect(alignShift(frame, frame, 16, 16)).toEqual({ dx: 0, dy: 0, error: 0 });
  });

  test('merge entry points refuse too few layers plainly', async () => {
    const layer = await solidLayer('one', 100);
    await expect(mergeHdrLayers([layer])).rejects.toThrow('at least two layers');
    await expect(photomergeLayers([layer])).rejects.toThrow('at least two layers');
    await expect(focusStackLayers([layer])).rejects.toThrow('at least two layers');
    await expect(stackStatisticsLayers([], 'median')).rejects.toThrow('at least one layer');
  });

  test('hdr, collage, focus stack and statistics produce PNGs through the barrel', async () => {
    const dark = await solidLayer('dark', 30);
    const bright = await solidLayer('bright', 220);
    const hdr = await mergeHdrLayers([dark, bright], { exposuresEv: [-2, 2] });
    expect(hdr.pngBase64.length).toBeGreaterThan(0);
    expect(hdr.shifts).toHaveLength(2);
    expect(hdr.dynamicRangeEv).toBeGreaterThan(0);

    const collage = await photomergeLayers([dark, bright], { layout: 'collage' });
    expect(collage.width).toBe(64);
    expect(collage.height).toBe(32);
    expect(collage.offsets).toEqual([
      { x: 0, y: 0 },
      { x: 32, y: 0 },
    ]);

    const stacked = await focusStackLayers([dark, bright]);
    expect(stacked.pngBase64.length).toBeGreaterThan(0);
    const median = await stackStatisticsLayers([dark, bright, dark], 'median');
    expect(median.pngBase64.length).toBeGreaterThan(0);
  });

  test('importRawImage opens a decodable image and refuses junk plainly', async () => {
    const layer = await solidLayer('raw', 90, 8, 8);
    const opened = await importRawImage('frame.dng', Buffer.from(layer.pngBase64, 'base64'));
    expect(opened.doc.width).toBe(8);
    expect(opened.doc.layers[0]?.name).toBe('Camera Raw');
    await expect(importRawImage('frame.cr3', Buffer.from('not an image'))).rejects.toThrow(
      'Cannot decode frame.cr3',
    );
  });
});
