import sharp from 'sharp';
import type { ImageDocument } from '../image-core';
import { depth16MasterTiff, previewPngBase64 } from '../image-depth';
import { floatTiffPixels } from '../image-hdr';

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
      `Cannot decode ${name}: proprietary RAW demosaicing needs a RAW decoder dependency decision (.agents/requirements/photoshop-editor.md D-decisions); DNG/TIFF-based RAW opens today`,
    );
  }
  if (!meta.width || !meta.height) throw new Error(`Cannot decode ${name}: no image dimensions`);
  // A 16-bit DNG/TIFF-based RAW keeps its depth as a layer master;
  // anything shallower opens at the depth it actually decoded to.
  const master = await depth16MasterTiff(buffer);
  const masterPixels = master ? floatTiffPixels(master) : null;
  const png =
    master && masterPixels
      ? Buffer.from(
          await previewPngBase64(masterPixels.rgba, masterPixels.width, masterPixels.height),
          'base64',
        )
      : await sharp(buffer).ensureAlpha().png().toBuffer();
  return {
    format: meta.format ?? 'raw',
    doc: {
      id: crypto.randomUUID(),
      name,
      width: meta.width,
      height: meta.height,
      updatedAt: new Date().toISOString(),
      bitDepth: master ? 16 : 8,
      layers: [
        {
          id: crypto.randomUUID(),
          name: 'Camera Raw',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'smart',
          pngBase64: png.toString('base64'),
          floatTiffBase64: master?.toString('base64'),
          floatMasterBitDepth: master ? 16 : undefined,
          rawSourcePngBase64: png.toString('base64'),
          rawSettings: { whiteBalance: 'as-shot', profile: 'color' },
          rawMasks: [],
        },
      ],
    },
  };
}
