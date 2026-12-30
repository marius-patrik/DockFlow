/** Adobe Color Swatch (.aco) colour-book import.
 *
 * Licensed colour books are import-only: no licensed data is bundled,
 * the user supplies their own file. ACO is Photoshop's swatch-library
 * format: a version 1 section (version, count, then per colour a
 * colour-space id + four 16-bit components), normally followed by a
 * version 2 section repeating the colours with UTF-16 names — the
 * named section wins when both are present. ACO carries no spot or
 * global flag, so entries import as normal process swatches.
 * Fail-closed: an unsupported version, truncated section or a colour
 * space with no self-contained definition (the licensed-book
 * reference spaces: Pantone/Focoltone/Trumatch/Toyo/HKS) throws
 * naming the problem instead of silently dropping swatches.
 */
import type { ColourBookEntry } from './ase-swatch-library';

const round2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const REFERENCE_SPACES: Record<number, string> = {
  3: 'Pantone',
  4: 'Focoltone',
  5: 'Trumatch',
  6: 'Toyo',
  10: 'HKS',
};

/** Parse a user-supplied .aco swatch library into entries in Dockflow
 * units (RGB 0-255, HSB degrees/percent, CMYK/grayscale percent,
 * Lab L 0-100). */
export function parseAcoSwatchLibrary(bytes: Uint8Array): ColourBookEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  let entries: ColourBookEntry[] | undefined;
  // A file holds one section, or a v1 section followed by its named
  // v2 repeat. Trailing bytes after the sections (Photoshop appends
  // custom-space data) are not colour records and are ignored.
  for (;;) {
    const section = readSection(view, bytes, offset);
    if (!section) break;
    entries = section.entries;
    offset = section.next;
    // Prefer the named v2 repeat when it follows the v1 section.
    const namedRepeatFollows =
      section.version === 1 && offset + 4 <= bytes.length && view.getUint16(offset) === 2;
    if (!namedRepeatFollows) break;
  }
  if (!entries) throw new Error('ACO colour book is truncated (header)');
  return entries;
}

function readSection(
  view: DataView,
  bytes: Uint8Array,
  start: number,
): { version: number; entries: ColourBookEntry[]; next: number } | null {
  if (start + 4 > bytes.length) return null;
  const version = view.getUint16(start);
  if (version !== 1 && version !== 2)
    throw new Error(`ACO colour book has unsupported version ${version}`);
  const count = view.getUint16(start + 2);
  let offset = start + 4;
  const entries: ColourBookEntry[] = [];
  for (let index = 0; index < count; index++) {
    if (offset + 10 > bytes.length)
      throw new Error(`ACO colour book is truncated (colour ${index})`);
    const colorSpace = view.getUint16(offset);
    const components = [0, 1, 2, 3].map((i) => view.getUint16(offset + 2 + i * 2));
    const signed = [0, 1, 2, 3].map((i) => view.getInt16(offset + 2 + i * 2));
    offset += 10;
    let name = '';
    if (version === 2) {
      if (offset + 4 > bytes.length)
        throw new Error(`ACO colour book is truncated (colour ${index} name)`);
      const chars = view.getUint32(offset);
      const nameStart = offset + 4;
      const nameEnd = nameStart + chars * 2;
      if (nameEnd > bytes.length)
        throw new Error(`ACO colour book is truncated (colour ${index} name)`);
      for (let i = nameStart; i < nameEnd; i += 2) {
        const code = view.getUint16(i);
        if (code !== 0) name += String.fromCharCode(code);
      }
      offset = nameEnd;
    }
    entries.push({
      name: name.trim() || `Imported swatch ${index + 1}`,
      kind: 'process',
      global: false,
      ...acoValues(colorSpace, components, signed, index),
    });
  }
  return { version, entries, next: offset };
}

function acoValues(
  colorSpace: number,
  components: number[],
  signed: number[],
  index: number,
): Pick<ColourBookEntry, 'colorMode' | 'values'> {
  const [c0 = 0, c1 = 0, c2 = 0, c3 = 0] = components;
  switch (colorSpace) {
    case 0:
      return { colorMode: 'rgb', values: [c0, c1, c2].map((v) => Math.round(v / 257)) };
    case 1:
      return {
        colorMode: 'hsb',
        values: [
          round2((c0 / 65535) * 360),
          round2((c1 / 65535) * 100),
          round2((c2 / 65535) * 100),
        ],
      };
    case 2:
      // ACO CMYK is inverted: 0 is 100% ink, 65535 is 0% ink.
      return {
        colorMode: 'cmyk',
        values: [c0, c1, c2, c3].map((v) => round2(((65535 - v) / 65535) * 100)),
      };
    case 7:
      return {
        colorMode: 'lab',
        values: [
          round2(clamp(c0, 0, 10000) / 100),
          round2(clamp(signed[1] ?? 0, -12800, 12700) / 100),
          round2(clamp(signed[2] ?? 0, -12800, 12700) / 100),
        ],
      };
    case 8:
      // Grayscale is K percent x100: 0 is white, 10000 is black.
      return { colorMode: 'grayscale', values: [round2(clamp(c0, 0, 10000) / 100)] };
    default: {
      const reference = REFERENCE_SPACES[colorSpace];
      throw new Error(
        reference
          ? `ACO colour ${index} references the licensed ${reference} book (colour space ${colorSpace}) and carries no colour definition to import`
          : `ACO colour ${index} has unknown colour space ${colorSpace}`,
      );
    }
  }
}
