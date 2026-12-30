import type { SocialPreviewFormat } from '@dockflow/lib/github-discovery';

/** Detect PNG/JPEG/GIF from magic bytes; null for anything else. */
export function sniffSocialPreviewFormat(bytes: Uint8Array): SocialPreviewFormat | null {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= png.length && png.every((byte, index) => bytes[index] === byte)) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'jpeg';
  const header = String.fromCharCode(...bytes.slice(0, 6));
  if (header === 'GIF87a' || header === 'GIF89a') return 'gif';
  return null;
}
