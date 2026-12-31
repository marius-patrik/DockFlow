import { PICTURE_FORMATS, type PictureFormatInfo } from './picture-format';

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/** Magic-byte format detection; extension is only a fallback. */
export function detectPictureFormat(bytes: Uint8Array, name = ''): PictureFormatInfo | null {
  const byId = (id: string) => PICTURE_FORMATS.find((format) => format.id === id) ?? null;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return byId('png');
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return byId('jpeg');
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return byId('gif');
  if (startsWith(bytes, [0x42, 0x4d])) return byId('bmp');
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return byId('webp');
  }
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])) {
    return byId('tiff');
  }
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
    return byId('svg');
  }
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return PICTURE_FORMATS.find((format) => format.extensions.includes(ext)) ?? null;
}
