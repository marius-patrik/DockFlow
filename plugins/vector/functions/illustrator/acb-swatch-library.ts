/** Adobe Color Book (.acb) colour-book import.
 *
 * Licensed colour books are import-only: no licensed data is bundled,
 * the user supplies their own book file and its exact definitions are
 * preserved. ACB is the Photoshop colour-book format (Pantone/HKS/
 * DIC/Toyo/Trumatch/Focoltone/ANPA catalogues ship this way): an
 * `8BCB` header with title/name prefix/name suffix/description
 * strings, one colour space for the whole book (RGB, CMYK or Lab),
 * then records of name + 6-character code + one byte per component.
 * Newer books append an 8-byte `spflspot`/`spflproc` trailer marking
 * the book spot or process; books without the trailer are spot
 * catalogues. Empty-name records are page padding and are skipped.
 * Fail-closed: a bad signature, unsupported version, unknown colour
 * space or truncated record throws naming the problem instead of
 * silently dropping swatches from the book.
 */
import type { ColourBookEntry } from './ase-swatch-library';

export interface AcbColourBook {
  title: string;
  entries: ColourBookEntry[];
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Adobe localisation wrapper (`$$$/colorbook/X/title=Text`) → Text,
 * with the `^R`/`^C` trademark/copyright escapes resolved. */
function unwrapAdobeString(raw: string): string {
  const text = raw.startsWith('$$$/') && raw.includes('=') ? raw.slice(raw.indexOf('=') + 1) : raw;
  return text.replaceAll('^R', '®').replaceAll('^C', '©');
}

/** Parse a user-supplied .acb colour book into title + swatch entries
 * in Dockflow units (RGB 0-255, CMYK percent, Lab L 0-100). */
export function parseAcbSwatchLibrary(bytes: Uint8Array): AcbColourBook {
  if (bytes.length < 8) throw new Error('ACB colour book is truncated (header)');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const signature = String.fromCharCode(...bytes.slice(0, 4));
  if (signature !== '8BCB')
    throw new Error(`Not an ACB colour book (signature ${JSON.stringify(signature)})`);
  const version = view.getUint16(4);
  if (version !== 1) throw new Error(`ACB colour book has unsupported version ${version}`);
  let offset = 8; // signature + version + book identifier
  const readString = (what: string): string => {
    if (offset + 4 > bytes.length) throw new Error(`ACB colour book is truncated (${what})`);
    const chars = view.getUint32(offset);
    const start = offset + 4;
    const end = start + chars * 2;
    if (end > bytes.length) throw new Error(`ACB colour book is truncated (${what})`);
    let text = '';
    for (let i = start; i < end; i += 2) {
      const code = view.getUint16(i);
      if (code !== 0) text += String.fromCharCode(code);
    }
    offset = end;
    return text;
  };
  const title = unwrapAdobeString(readString('title')).trim();
  const prefix = unwrapAdobeString(readString('name prefix'));
  const suffix = unwrapAdobeString(readString('name suffix'));
  readString('description');
  if (offset + 8 > bytes.length) throw new Error('ACB colour book is truncated (header counts)');
  const count = view.getUint16(offset);
  // offset + 2 page size, offset + 4 page selector offset: display only.
  const colorSpace = view.getUint16(offset + 6);
  offset += 8;
  const spaces: Record<number, { colorMode: ColourBookEntry['colorMode']; components: number }> = {
    0: { colorMode: 'rgb', components: 3 },
    2: { colorMode: 'cmyk', components: 4 },
    7: { colorMode: 'lab', components: 3 },
  };
  const space = spaces[colorSpace];
  if (!space) throw new Error(`ACB colour book has unknown colour space ${colorSpace}`);
  const rawEntries: { name: string; values: number[] }[] = [];
  for (let record = 0; record < count; record++) {
    const name = readString(`record ${record} name`);
    const bodyEnd = offset + 6 + space.components;
    if (bodyEnd > bytes.length)
      throw new Error(`ACB colour book is truncated (record ${record} body)`);
    const components = [...bytes.slice(offset + 6, bodyEnd)];
    offset = bodyEnd;
    // Empty-name records are page padding, not colours.
    if (!name.trim()) continue;
    rawEntries.push({
      name: `${prefix}${name}${suffix}`.trim(),
      values: acbValues(space.colorMode, components),
    });
  }
  const trailer = String.fromCharCode(...bytes.slice(offset, offset + 8));
  const spot = trailer !== 'spflproc';
  return {
    title,
    entries: rawEntries.map((entry) => ({
      name: entry.name || 'Imported swatch',
      ...(title ? { group: title } : {}),
      kind: spot ? ('spot' as const) : ('process' as const),
      global: spot,
      colorMode: space.colorMode,
      values: entry.values,
    })),
  };
}

function acbValues(colorMode: ColourBookEntry['colorMode'], components: number[]): number[] {
  switch (colorMode) {
    case 'rgb':
      return components;
    case 'cmyk':
      // ACB CMYK bytes are inverted: 255 is 0% ink, 0 is 100% ink.
      return components.map((byte) => round2(((255 - byte) / 255) * 100));
    default:
      // Lab: L quantized to a byte, a/b offset by 128.
      return [
        round2(((components[0] ?? 0) / 255) * 100),
        (components[1] ?? 128) - 128,
        (components[2] ?? 128) - 128,
      ];
  }
}
