import { type FileEncoding, SINGLE_BYTE_LABELS } from './file-encoding';

export function decodeFileBuffer(buffer: Buffer, encoding: FileEncoding): string {
  switch (encoding) {
    case 'utf8':
    case 'utf8bom':
      return buffer.toString('utf8').replace(/^\uFEFF/, '');
    case 'utf16le':
      return new TextDecoder('utf-16le').decode(buffer).replace(/^\uFEFF/, '');
    case 'utf16be':
      return new TextDecoder('utf-16be').decode(buffer).replace(/^\uFEFF/, '');
    default:
      return new TextDecoder(SINGLE_BYTE_LABELS[encoding]).decode(buffer);
  }
}
