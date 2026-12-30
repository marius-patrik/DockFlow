import sharp from 'sharp';

export async function encodePng(width: number, height: number, rgba: Uint8Array): Promise<Buffer> {
  return sharp(Buffer.from(rgba), { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}
