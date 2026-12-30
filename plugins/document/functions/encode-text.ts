import type { TextEncoding } from './file-formats';

export function encodeText(text: string, encoding: TextEncoding): Uint8Array {
  if (encoding === 'utf-8') return new TextEncoder().encode(text);
  if (encoding === 'windows-1252') {
    // Lossy by design (Word shows '?' too); smart punctuation maps back.
    const reverse: Record<string, number> = {
      '\u20AC': 0x80,
      '\u201A': 0x82,
      '\u0192': 0x83,
      '\u201E': 0x84,
      '\u2026': 0x85,
      '\u2020': 0x86,
      '\u2021': 0x87,
      '\u02C6': 0x88,
      '\u2030': 0x89,
      '\u0160': 0x8a,
      '\u2039': 0x8b,
      '\u0152': 0x8c,
      '\u017D': 0x8e,
      '\u2018': 0x91,
      '\u2019': 0x92,
      '\u201C': 0x93,
      '\u201D': 0x94,
      '\u2022': 0x95,
      '\u2013': 0x96,
      '\u2014': 0x97,
      '\u02DC': 0x98,
      '\u2122': 0x99,
      '\u0161': 0x9a,
      '\u203A': 0x9b,
      '\u0153': 0x9c,
      '\u017E': 0x9e,
      '\u0178': 0x9f,
    };
    return Uint8Array.from(text, (char) => {
      const code = char.codePointAt(0) ?? 0x3f;
      if (code < 0x100) return code;
      return reverse[char] ?? 0x3f;
    });
  }
  const littleEndian = encoding === 'utf-16le';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = littleEndian ? 0xff : 0xfe;
  bytes[1] = littleEndian ? 0xfe : 0xff;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    bytes[2 + index * 2] = littleEndian ? code & 0xff : code >> 8;
    bytes[3 + index * 2] = littleEndian ? code >> 8 : code & 0xff;
  }
  return bytes;
}
