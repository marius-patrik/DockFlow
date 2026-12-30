import { describe, expect, test } from 'bun:test';
import { decodeBmp } from '../../../packages/client/src/lib/illustrator/decode-bmp';
import { decodeTga } from '../../../packages/client/src/lib/illustrator/decode-tga';
import { detectFormat } from '../../../packages/client/src/lib/illustrator/detect-format';
import { encodeBmp } from '../../../packages/client/src/lib/illustrator/encode-bmp';
import { encodeTga } from '../../../packages/client/src/lib/illustrator/encode-tga';
import { formatEntry } from '../../../packages/client/src/lib/illustrator/format-entry';
import type { RasterImage } from '../../../packages/client/src/lib/illustrator/raster-codecs';

const image: RasterImage = {
  width: 3,
  height: 2,
  rgba: new Uint8Array([
    255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120,
  ]),
};

describe('illustrator BMP/TGA raster codecs (§26)', () => {
  test('BMP 32bpp round-trips RGBA exactly and detects by magic', () => {
    const bytes = encodeBmp(image);
    expect(String.fromCharCode(bytes[0] as number, bytes[1] as number)).toBe('BM');
    expect(decodeBmp(bytes)).toEqual(image);
    expect(detectFormat(bytes, 'artwork.bin').format).toBe('bmp');
    expect(formatEntry('bmp')?.write).toBe('full');
  });

  test('BMP 24bpp drops alpha to opaque and pads rows', () => {
    const decoded = decodeBmp(encodeBmp(image, { alpha: false }));
    expect(decoded.width).toBe(3);
    expect([...decoded.rgba.slice(0, 4)]).toEqual([255, 0, 0, 255]);
    expect([...decoded.rgba.slice(12, 16)]).toEqual([10, 20, 30, 255]);
  });

  test('TGA raw and RLE round-trip RGBA exactly, footer detects', () => {
    for (const rle of [false, true]) {
      const bytes = encodeTga(image, { rle });
      expect(bytes[2]).toBe(rle ? 10 : 2);
      expect(decodeTga(bytes)).toEqual(image);
      expect(detectFormat(bytes, 'artwork.bin').format).toBe('tga');
    }
    expect(formatEntry('tga')?.write).toBe('full');
  });

  test('TGA RLE compresses a flat run and 24bpp is opaque', () => {
    const flat: RasterImage = {
      width: 64,
      height: 4,
      rgba: new Uint8Array(64 * 4 * 4).map((_, i) => [200, 30, 30, 255][i % 4] as number),
    };
    const rle = encodeTga(flat, { rle: true });
    expect(rle.length).toBeLessThan(flat.rgba.length / 4);
    expect(decodeTga(rle)).toEqual(flat);
    const opaque = decodeTga(encodeTga(image, { alpha: false }));
    expect(opaque.rgba[7]).toBe(255);
    expect(opaque.rgba[0]).toBe(255);
  });

  test('decoders fail closed with named errors on junk', () => {
    expect(() => decodeBmp(new Uint8Array([1, 2, 3]))).toThrow('BM signature');
    expect(() => decodeBmp(encodeBmp(image).slice(0, 60))).toThrow('truncated BMP');
    expect(() => decodeTga(new Uint8Array(4))).toThrow('truncated TGA');
    expect(() => encodeBmp({ width: 2, height: 2, rgba: new Uint8Array(4) })).toThrow(
      'RGBA buffer too small',
    );
  });
});
