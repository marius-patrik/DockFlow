import sharp from 'sharp';
import type { ImageDocument } from '../image-core';

/** Open a RAW/DNG file through sharp (libvips); honest error otherwise. */
export async function importRawImage(
  name: string,
  buffer: Buffer,
): Promise<{ doc: ImageDocument; format: string }> {
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    throw new Error(
      `Cannot decode ${name}: proprietary RAW demosaicing needs a RAW decoder dependency decision (.agents/notes/plans/photoshop-editor.md D-decisions); DNG/TIFF-based RAW opens today`,
    );
  }
  if (!meta.width || !meta.height) throw new Error(`Cannot decode ${name}: no image dimensions`);
  const png = await sharp(buffer).ensureAlpha().png().toBuffer();
  return {
    format: meta.format ?? 'raw',
    doc: {
      id: crypto.randomUUID(),
      name,
      width: meta.width,
      height: meta.height,
      updatedAt: new Date().toISOString(),
      bitDepth: 16,
      layers: [
        {
          id: crypto.randomUUID(),
          name: 'Camera Raw',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'smart',
          pngBase64: png.toString('base64'),
          rawSourcePngBase64: png.toString('base64'),
          rawSettings: { whiteBalance: 'as-shot', profile: 'color' },
          rawMasks: [],
        },
      ],
    },
  };
}
