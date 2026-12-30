import { compressPlan } from '@dockflow/plugin-document/functions/compress-plan';
import { validatePictureInsert } from '@dockflow/plugin-document/functions/validate-picture-insert';
import sharp from 'sharp';

/**
 * Insert > Pictures server side (.agents/requirements/document-insert-pictures.md):
 * file parsing/conversion stays on the server — sharp reads metadata,
 * converts TIFF to PNG, and applies Compress Pictures resizes. Browser-
 * native formats pass through byte-identical.
 */

export interface PreparedPicture {
  dataUrl: string;
  mime: string;
  format: string;
  width: number;
  height: number;
  converted: boolean;
  sizeBytes: number;
}

export async function preparePicture(input: {
  name: string;
  base64: string;
  compress?: { widthCm: number | null; ppi: number } | undefined;
}): Promise<PreparedPicture> {
  const buffer = Buffer.from(input.base64, 'base64');
  const validation = validatePictureInsert({
    name: input.name,
    sizeBytes: buffer.length,
    bytes: new Uint8Array(buffer),
  });
  if (!validation.ok || !validation.format) {
    throw new Error(validation.error ?? 'That file is not a supported picture.');
  }
  const format = validation.format;
  let pipeline = sharp(buffer, { animated: format.id === 'gif' });
  const metadata = await pipeline.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (!width || !height) {
    throw new Error('That picture could not be decoded.');
  }
  let converted = false;
  let mime = format.mime;
  let out = buffer;
  const plan = input.compress
    ? compressPlan({
        naturalWidth: width,
        naturalHeight: height,
        widthCm: input.compress.widthCm,
        ppi: input.compress.ppi,
      })
    : null;
  if (plan && plan.scale < 1) {
    pipeline = pipeline.resize(plan.width, plan.height);
    converted = true;
  }
  if (format.serverConvert || converted) {
    // TIFF (and any compressed picture) lands as PNG; JPEG stays JPEG
    // when only resizing so photos do not balloon.
    if (format.id === 'jpeg' && !format.serverConvert) {
      out = await pipeline.jpeg({ quality: 88 }).toBuffer();
    } else {
      out = await pipeline.png().toBuffer();
      mime = 'image/png';
    }
    converted = true;
  }
  const finalMeta = converted ? await sharp(out).metadata() : metadata;
  return {
    dataUrl: `data:${mime};base64,${out.toString('base64')}`,
    mime,
    format: format.id,
    width: finalMeta.width ?? width,
    height: finalMeta.height ?? height,
    converted,
    sizeBytes: out.length,
  };
}
