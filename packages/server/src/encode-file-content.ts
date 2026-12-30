import { FILE_ENCODING_LABELS, type FileEncoding, SINGLE_BYTE_LABELS } from './file-encoding';

function encodeSingleByte(content: string, encoding: FileEncoding): Buffer {
  const decoder = new TextDecoder(SINGLE_BYTE_LABELS[encoding]);
  const reverse = new Map<string, number>();
  for (let byte = 0; byte < 256; byte++) {
    const char = decoder.decode(new Uint8Array([byte]));
    // First byte wins for duplicate mappings (e.g. undefined slots that
    // decode to the C1 control of the same value).
    if (!reverse.has(char)) reverse.set(char, byte);
  }
  const bytes: number[] = [];
  for (const char of content) {
    const byte = reverse.get(char);
    if (byte === undefined) {
      throw new Error(
        `Character ${JSON.stringify(char)} cannot be represented in ${FILE_ENCODING_LABELS[encoding]}`,
      );
    }
    bytes.push(byte);
  }
  return Buffer.from(bytes);
}

export function encodeFileContent(content: string, encoding: FileEncoding): Buffer {
  switch (encoding) {
    case 'utf8':
      return Buffer.from(content, 'utf8');
    case 'utf8bom':
      return Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(content, 'utf8')]);
    case 'utf16le':
      return Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(content, 'utf16le')]);
    case 'utf16be': {
      const le = Buffer.from(content, 'utf16le');
      const be = Buffer.alloc(le.length + 2);
      be[0] = 0xfe;
      be[1] = 0xff;
      for (let i = 0; i + 1 < le.length; i += 2) {
        be[i + 2] = le[i + 1] as number;
        be[i + 3] = le[i] as number;
      }
      return be;
    }
    default:
      return encodeSingleByte(content, encoding);
  }
}
