import type { TextEncoding } from './file-formats';
import { startsWith } from './file-formats-starts-with';

export function detectTextEncoding(bytes: Uint8Array): TextEncoding {
  if (startsWith(bytes, [0xef, 0xbb, 0xbf])) return 'utf-8';
  if (startsWith(bytes, [0xff, 0xfe])) return 'utf-16le';
  if (startsWith(bytes, [0xfe, 0xff])) return 'utf-16be';
  // No BOM: NUL pattern betrays UTF-16, invalid UTF-8 betrays a codepage.
  const sample = bytes.subarray(0, 512);
  let nulOdd = 0;
  let nulEven = 0;
  sample.forEach((byte, index) => {
    if (byte === 0) {
      if (index % 2 === 0) nulEven += 1;
      else nulOdd += 1;
    }
  });
  if (nulOdd > 8 && nulEven === 0) return 'utf-16le';
  if (nulEven > 8 && nulOdd === 0) return 'utf-16be';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return 'utf-8';
  } catch {
    // Fatal UTF-8 decode failed: that failure is the encoding probe's answer.
    return 'windows-1252';
  }
}
