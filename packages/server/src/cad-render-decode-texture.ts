import type { CadRenderTexture } from '@dockflow/plugin-cad/functions/render';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import sharp from 'sharp';

export async function decodeTexture(dataUrl: string): Promise<CadRenderTexture | null> {
  const match = /^data:image\/[a-z+.-]+;base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  try {
    const { data, info } = await sharp(Buffer.from(match[1] ?? '', 'base64'))
      .resize(128, 128, { fit: 'inside' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, rgba: new Uint8Array(data) };
  } catch (error) {
    ignoreCaughtError(
      'decode texture in cad render',
      error,
      'unreadable media is an expected probe outcome',
    );
    return null;
  }
}
