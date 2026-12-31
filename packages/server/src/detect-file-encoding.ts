import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { FileEncoding } from './file-encoding';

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
