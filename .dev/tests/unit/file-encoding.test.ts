import { describe, expect, test } from 'bun:test';
import { decodeFileBuffer } from '../../../packages/server/src/decode-file-buffer';
import { detectFileEncoding } from '../../../packages/server/src/detect-file-encoding';
import { encodeFileContent } from '../../../packages/server/src/encode-file-content';
import { FILE_ENCODINGS } from '../../../packages/server/src/file-encoding';

describe('file encoding codec', () => {
  test('every supported encoding round-trips Slovak text', () => {
    const text = 'Príliš žltučký kôň\n';
    for (const encoding of FILE_ENCODINGS) {
      // Windows-1252 / ISO-8859-1 cannot represent Slovak diacritics.
      if (encoding === 'windows1252' || encoding === 'iso88591') continue;
      const bytes = encodeFileContent(text, encoding);
      expect(decodeFileBuffer(bytes, encoding)).toBe(text);
    }
  });

  test('detection: BOMs, strict UTF-8, single-byte fallback', () => {
    expect(detectFileEncoding(encodeFileContent('a', 'utf8bom'))).toBe('utf8bom');
    expect(detectFileEncoding(encodeFileContent('a', 'utf16le'))).toBe('utf16le');
    expect(detectFileEncoding(encodeFileContent('a', 'utf16be'))).toBe('utf16be');
    expect(detectFileEncoding(Buffer.from('čau', 'utf8'))).toBe('utf8');
    expect(detectFileEncoding(encodeFileContent('café', 'windows1252'))).toBe('windows1252');
  });

  test('unrepresentable character is an error, not silent loss', () => {
    expect(() => encodeFileContent('kôň', 'windows1252')).toThrow(/cannot be represented/);
  });

  test('UTF-16 BE bytes are big-endian with BOM', () => {
    expect([...encodeFileContent('AB', 'utf16be')]).toEqual([0xfe, 0xff, 0, 65, 0, 66]);
  });
});
