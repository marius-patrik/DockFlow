import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * File text encodings for the editor encoding picker (VS Code parity
 * slice 6, general customisation). Server-side only: files.read decodes
 * bytes with the requested/detected encoding, files.write encodes back,
 * so the client always edits a JS string. Supported set covers the
 * VS Code picker entries that round-trip exactly here; a character the
 * target encoding cannot represent is an error, never silent loss.
 */

export const FILE_ENCODINGS = [
  'utf8',
  'utf8bom',
  'utf16le',
  'utf16be',
  'windows1250',
  'windows1252',
  'iso88591',
  'iso88592',
] as const;

export type FileEncoding = (typeof FILE_ENCODINGS)[number];

export const FILE_ENCODING_LABELS: Record<FileEncoding, string> = {
  utf8: 'UTF-8',
  utf8bom: 'UTF-8 with BOM',
  utf16le: 'UTF-16 LE',
  utf16be: 'UTF-16 BE',
  windows1250: 'Windows 1250',
  windows1252: 'Windows 1252',
  iso88591: 'ISO 8859-1',
  iso88592: 'ISO 8859-2',
};

const SINGLE_BYTE_LABELS: Partial<Record<FileEncoding, string>> = {
  windows1250: 'windows-1250',
  windows1252: 'windows-1252',
  iso88591: 'iso-8859-1',
  iso88592: 'iso-8859-2',
};

/** Detect from BOM, else strict UTF-8, else Windows-1252 fallback. */
export function detectFileEncoding(buffer: Buffer): FileEncoding {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return 'utf8bom';
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) return 'utf16le';
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) return 'utf16be';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return 'utf8';
  } catch (error) {
    ignoreCaughtError(
      'detect file encoding in file encoding',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return 'windows1252';
  }
}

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
