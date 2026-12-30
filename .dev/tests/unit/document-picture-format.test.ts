import { describe, expect, test } from 'bun:test';
import { altTextFromFilename } from '../../../packages/client/src/lib/document/alt-text-from-filename';
import { compressPlan } from '../../../packages/client/src/lib/document/compress-plan';
import { cropForAspect } from '../../../packages/client/src/lib/document/crop-for-aspect';
import { defaultPictureFormat } from '../../../packages/client/src/lib/document/default-picture-format';
import { detectPictureFormat } from '../../../packages/client/src/lib/document/detect-picture-format';
import { normalizePictureFormat } from '../../../packages/client/src/lib/document/normalize-picture-format';
import { pictureCssStyle } from '../../../packages/client/src/lib/document/picture-css-style';
import { resetPictureFormat } from '../../../packages/client/src/lib/document/reset-picture-format';
import { resizePicture } from '../../../packages/client/src/lib/document/resize-picture';
import { validatePictureInsert } from '../../../packages/client/src/lib/document/validate-picture-insert';

const bytes = (...values: number[]) => new Uint8Array(values);

describe('picture format detection + insert validation', () => {
  test('magic bytes win over the file name', () => {
    expect(detectPictureFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d), 'x.jpg')?.id).toBe('png');
    expect(detectPictureFormat(bytes(0xff, 0xd8, 0xff, 0xe0))?.id).toBe('jpeg');
    expect(detectPictureFormat(bytes(0x47, 0x49, 0x46, 0x38, 0x39))?.id).toBe('gif');
    expect(detectPictureFormat(bytes(0x42, 0x4d, 0x36))?.id).toBe('bmp');
    expect(
      detectPictureFormat(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50))?.id,
    ).toBe('webp');
    expect(detectPictureFormat(bytes(0x49, 0x49, 0x2a, 0x00))?.id).toBe('tiff');
    expect(detectPictureFormat(new TextEncoder().encode('<svg xmlns="x"></svg>'))?.id).toBe('svg');
    expect(detectPictureFormat(bytes(1, 2, 3), 'photo.tiff')?.id).toBe('tiff');
    expect(detectPictureFormat(bytes(1, 2, 3), 'notes.txt')).toBeNull();
  });

  test('validation refuses empty, oversize, unknown and EMF/WMF', () => {
    expect(validatePictureInsert({ name: 'a.png', sizeBytes: 0 }).ok).toBe(false);
    expect(validatePictureInsert({ name: 'a.png', sizeBytes: 26 * 1024 * 1024 }).error).toContain(
      '25 MB',
    );
    expect(validatePictureInsert({ name: 'a.txt', sizeBytes: 10 }).ok).toBe(false);
    const emf = validatePictureInsert({ name: 'a.emf', sizeBytes: 10 });
    expect(emf.ok).toBe(false);
    expect(emf.error).toContain('EMF');
    expect(validatePictureInsert({ name: 'a.tif', sizeBytes: 10 }).format?.serverConvert).toBe(
      true,
    );
  });

  test('alt text humanises the file name', () => {
    expect(altTextFromFilename('IMG_2041-final.PNG')).toBe('IMG 2041 final');
    expect(altTextFromFilename('résumé-scan.jpg')).toBe('résumé scan');
  });
});

describe('picture format model', () => {
  test('junk normalises to stock formatting', () => {
    const format = normalizePictureFormat({
      widthCm: -3,
      brightness: 500,
      borderColor: 'red',
      crop: { left: 80, right: 80, top: 'x' },
      altText: 42,
    });
    expect(format.widthCm).toBeNull();
    expect(format.brightness).toBe(100);
    expect(format.borderColor).toBeNull();
    expect(format.crop.left + format.crop.right).toBeCloseTo(95);
    expect(format.crop.top).toBe(0);
    expect(format.altText).toBe('');
    expect(format.lockAspect).toBe(true);
  });

  test('default size caps at text width and keeps aspect', () => {
    const big = defaultPictureFormat(4000, 2000, 'Big');
    expect(big.widthCm).toBe(16);
    expect(big.heightCm).toBe(8);
    const small = defaultPictureFormat(96, 96);
    expect(small.widthCm).toBe(2.54);
    expect(small.heightCm).toBe(2.54);
  });

  test('locked resize derives the other side; unlocked does not', () => {
    const format = defaultPictureFormat(400, 200);
    const wider = resizePicture(format, { widthCm: 10 }, 2);
    expect(wider.heightCm).toBe(5);
    const taller = resizePicture(format, { heightCm: 3 }, 2);
    expect(taller.widthCm).toBe(6);
    const free = resizePicture({ ...format, lockAspect: false }, { widthCm: 10 }, 2);
    expect(free.heightCm).toBe(format.heightCm);
  });

  test('aspect crop centres and clears', () => {
    const square = cropForAspect(1600, 900, 1);
    expect(square.left).toBeCloseTo(square.right);
    expect(square.top).toBe(0);
    const visible = 1600 * (1 - (square.left + square.right) / 100);
    expect(visible).toBeCloseTo(900, 0);
    const wide = cropForAspect(900, 1600, 16 / 9);
    expect(wide.top).toBeCloseTo(wide.bottom);
    expect(cropForAspect(1600, 900, null)).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
    expect(cropForAspect(1600, 900, 16 / 9).left).toBe(0);
  });

  test('reset keeps alt text, drops formatting', () => {
    const format = normalizePictureFormat({
      widthCm: 4,
      brightness: 40,
      crop: { left: 10 },
      altText: 'Keep me',
      decorative: true,
    });
    const reset = resetPictureFormat(format, 400, 200);
    expect(reset.altText).toBe('Keep me');
    expect(reset.brightness).toBe(0);
    expect(reset.crop.left).toBe(0);
    expect(reset.widthCm).toBe(10.58);
  });

  test('compress plan targets ppi and never upscales', () => {
    const plan = compressPlan({ naturalWidth: 4000, naturalHeight: 2000, widthCm: 16, ppi: 150 });
    expect(plan.width).toBe(945);
    expect(plan.height).toBe(473);
    const small = compressPlan({ naturalWidth: 300, naturalHeight: 150, widthCm: 16, ppi: 330 });
    expect(small.scale).toBe(1);
    expect(small.width).toBe(300);
  });

  test('css style carries size, filter, crop and border', () => {
    const style = pictureCssStyle(
      normalizePictureFormat({
        widthCm: 8,
        heightCm: 4,
        brightness: 20,
        saturation: -50,
        crop: { left: 10, top: 5 },
        borderColor: '#FF0000',
        borderWidthPt: 1.5,
      }),
    );
    expect(style).toContain('width:8cm');
    expect(style).toContain('brightness(1.2)');
    expect(style).toContain('saturate(0.5)');
    expect(style).toContain('clip-path:inset(5% 0% 0% 10%)');
    expect(style).toContain('border:1.5pt solid #ff0000');
    expect(pictureCssStyle(normalizePictureFormat(null))).toBe('');
  });
});
