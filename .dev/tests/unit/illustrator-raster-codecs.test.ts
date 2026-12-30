import { describe, expect, test } from 'bun:test';
import { decodeBmp } from '@dockflow/plugin-vector/functions/illustrator/decode-bmp';
<<<<<<< HEAD
import { decodePsd } from '@dockflow/plugin-vector/functions/illustrator/decode-psd';
import { decodeTga } from '@dockflow/plugin-vector/functions/illustrator/decode-tga';
import { detectFormat } from '@dockflow/plugin-vector/functions/illustrator/detect-format';
import { encodeBmp } from '@dockflow/plugin-vector/functions/illustrator/encode-bmp';
import { encodePsd } from '@dockflow/plugin-vector/functions/illustrator/encode-psd';
=======
import { decodeTga } from '@dockflow/plugin-vector/functions/illustrator/decode-tga';
import { detectFormat } from '@dockflow/plugin-vector/functions/illustrator/detect-format';
import { encodeBmp } from '@dockflow/plugin-vector/functions/illustrator/encode-bmp';
>>>>>>> origin/agent/fix-final-devtools
import { encodeTga } from '@dockflow/plugin-vector/functions/illustrator/encode-tga';
import { formatEntry } from '@dockflow/plugin-vector/functions/illustrator/format-entry';
import type { RasterImage } from '@dockflow/plugin-vector/functions/illustrator/raster-codecs';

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

  test('PSD layered write round-trips layers, names, opacity, visibility, composite', () => {
    const top: RasterImage = {
      width: 3,
      height: 2,
      rgba: new Uint8Array(3 * 2 * 4).map((_, i) => [200, 10, 10, 128][i % 4] as number),
    };
    const bytes = encodePsd(image, {
      layers: [
        { name: 'Vrchní vrstva', image: top, opacity: 0.5 },
        { name: 'Background', image, visible: false },
      ],
    });
    expect(new TextDecoder('latin1').decode(bytes.slice(0, 4))).toBe('8BPS');
    expect(detectFormat(bytes, 'artwork.bin').format).toBe('psd');
    expect(formatEntry('psd')?.write).toBe('partial');
    const decoded = decodePsd(bytes);
    expect(decoded.width).toBe(3);
    expect(decoded.height).toBe(2);
    expect(decoded.composite).toEqual(image);
    expect(decoded.layers.map((layer) => layer.name)).toEqual(['Vrchní vrstva', 'Background']);
    expect(decoded.layers[0]?.image).toEqual(top);
    expect(decoded.layers[0]?.opacity).toBeCloseTo(0.5, 2);
    expect(decoded.layers[0]?.visible).toBe(true);
    expect(decoded.layers[1]?.image).toEqual(image);
    expect(decoded.layers[1]?.visible).toBe(false);
  });

  test('PSD defaults to one Background layer and RLE shrinks flat artwork', () => {
    const flat: RasterImage = {
      width: 64,
      height: 64,
      rgba: new Uint8Array(64 * 64 * 4).map((_, i) => [20, 120, 200, 255][i % 4] as number),
    };
    const bytes = encodePsd(flat);
    expect(bytes.length).toBeLessThan(flat.rgba.length / 4);
    const decoded = decodePsd(bytes);
    expect(decoded.layers.map((layer) => layer.name)).toEqual(['Background']);
    expect(decoded.composite).toEqual(flat);
    const opaque = decodePsd(encodePsd(image, { alpha: false }));
    expect(opaque.composite.rgba[7]).toBe(255);
    expect(opaque.layers[0]?.image.rgba[3]).toBe(255);
  });

  test('PSD refuses mismatched layers and unsupported variants by name', () => {
    expect(() =>
      encodePsd(image, { layers: [{ name: 'Small', image: { ...image, width: 2 } }] }),
    ).toThrow('full-canvas layers only');
    expect(() => decodePsd(new Uint8Array([1, 2, 3]))).toThrow('8BPS signature');
    const psb = encodePsd(image);
    psb[5] = 2; // version 2 = PSB
    expect(() => decodePsd(psb)).toThrow('PSB');
    expect(() => decodePsd(encodePsd(image).slice(0, 40))).toThrow('truncated PSD');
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
