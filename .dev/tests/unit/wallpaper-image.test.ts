import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import { processWallpaperImage } from '../../../packages/server/src/wallpaper/process-wallpaper-image';

async function png(width: number, height: number): Promise<Uint8Array> {
  const data = await sharp({
    create: { width, height, channels: 3, background: { r: 40, g: 90, b: 160 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(data);
}

describe('processWallpaperImage', () => {
  test('re-encodes a PNG upload as WebP at natural size', async () => {
    const processed = await processWallpaperImage(await png(320, 200));
    expect(processed.contentType).toBe('image/webp');
    expect(processed.width).toBe(320);
    expect(processed.height).toBe(200);
    const metadata = await sharp(Buffer.from(processed.bytes)).metadata();
    expect(metadata.format).toBe('webp');
  });

  test('caps oversize dimensions inside 3840x2160 without enlarging', async () => {
    const processed = await processWallpaperImage(await png(5000, 1000));
    expect(processed.width).toBe(3840);
    expect(processed.height).toBe(768);
  });

  test('rejects non-image bytes with a readable error', async () => {
    await expect(
      processWallpaperImage(new TextEncoder().encode('not an image at all')),
    ).rejects.toThrow('not a supported image');
    await expect(processWallpaperImage(new Uint8Array())).rejects.toThrow('between 1 byte');
  });
});
