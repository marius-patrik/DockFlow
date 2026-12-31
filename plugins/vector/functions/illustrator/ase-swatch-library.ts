/** Adobe Swatch Exchange (.ase) colour-book import (PLAN row 30).
 *
 * Licensed colour books (Pantone/HKS/DIC/Toyo/Trumatch/Focoltone/ANPA
 * and friends) are import-only: no licensed data is bundled, the user
 * supplies their own book file and its exact spot definitions are
 * preserved. ASE is the interchange format those books ship in, so
 * this parser turns a user-supplied .ase file into swatch entries in
 * Dockflow units (RGB 0-255, CMYK/grayscale percent, Lab L 0-100).
 * Fail-closed: a bad signature, truncated block, unknown colour
 * model or unknown colour type throws naming the problem instead of
 * silently dropping swatches from the book. Unknown block types are
 * skipped by their declared length so newer files still import.
 */

/** One imported colour-book swatch in Dockflow units, shared by the
 * ASE, ACB and ACO parsers (HSB only arrives via ACO). */
export interface ColourBookEntry {
  name: string;
  group?: string;
  kind: 'process' | 'spot';
  global: boolean;
  colorMode: 'rgb' | 'cmyk' | 'hsb' | 'lab' | 'grayscale';
  values: number[];
}

export type AseSwatchEntry = ColourBookEntry;

const BLOCK_GROUP_START = 0xc001;
const BLOCK_GROUP_END = 0xc002;
const BLOCK_COLOR = 0x0001;

const round2 = (v: number) => Math.round(v * 100) / 100;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Parse a user-supplied .ase colour book into swatch entries. */
export function parseAseSwatchLibrary(bytes: Uint8Array): AseSwatchEntry[] {
  if (bytes.length < 12) throw new Error('ASE colour book is truncated (header)');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const signature = String.fromCharCode(...bytes.slice(0, 4));
  if (signature !== 'ASEF')
    throw new Error(`Not an ASE colour book (signature ${JSON.stringify(signature)})`);
  const blockCount = view.getUint32(8);
  const entries: AseSwatchEntry[] = [];
  let group: string | undefined;
  let offset = 12;
  for (let block = 0; block < blockCount; block++) {
    if (offset + 6 > bytes.length)
      throw new Error(`ASE colour book is truncated (block ${block} header)`);
    const type = view.getUint16(offset);
    const length = view.getUint32(offset + 2);
    const body = offset + 6;
    if (body + length > bytes.length)
      throw new Error(`ASE colour book is truncated (block ${block} body)`);
    if (type === BLOCK_GROUP_START || type === BLOCK_COLOR) {
      const { name, next } = readName(view, body, body + length, block);
      if (type === BLOCK_GROUP_START) {
        group = name || undefined;
      } else {
        entries.push(readColor(view, bytes, next, body + length, name, group, block));
      }
    } else if (type === BLOCK_GROUP_END) {
      group = undefined;
    }
    // Unknown block types skip by length (forward compatibility).
    offset = body + length;
  }
  return entries;
}

function readName(
  view: DataView,
  start: number,
  end: number,
  block: number,
): { name: string; next: number } {
  if (start + 2 > end) throw new Error(`ASE colour book is truncated (block ${block} name)`);
  const chars = view.getUint16(start);
  const nameStart = start + 2;
  const nameEnd = nameStart + chars * 2;
  if (nameEnd > end) throw new Error(`ASE colour book is truncated (block ${block} name)`);
  let name = '';
  for (let i = nameStart; i < nameEnd; i += 2) {
    const code = view.getUint16(i);
    if (code !== 0) name += String.fromCharCode(code);
  }
  return { name: name.trim(), next: nameEnd };
}

function readColor(
  view: DataView,
  bytes: Uint8Array,
  start: number,
  end: number,
  name: string,
  group: string | undefined,
  block: number,
): AseSwatchEntry {
  if (start + 4 > end) throw new Error(`ASE colour book is truncated (block ${block} model)`);
  const model = String.fromCharCode(...bytes.slice(start, start + 4));
  const counts: Record<string, number> = { 'RGB ': 3, CMYK: 4, 'LAB ': 3, GRAY: 1 };
  const count = counts[model];
  if (count === undefined)
    throw new Error(
      `ASE colour book block ${block} has unknown colour model ${JSON.stringify(model)}`,
    );
  const valuesStart = start + 4;
  const typeOffset = valuesStart + count * 4;
  if (typeOffset + 2 > end) throw new Error(`ASE colour book is truncated (block ${block} values)`);
  const raw: number[] = [];
  for (let i = 0; i < count; i++) {
    const value = view.getFloat32(valuesStart + i * 4);
    if (!Number.isFinite(value))
      throw new Error(`ASE colour book block ${block} has a non-finite colour value`);
    raw.push(value);
  }
  // ASE colour type: 0 global process, 1 spot, 2 normal process.
  const colorType = view.getUint16(typeOffset);
  if (colorType > 2)
    throw new Error(`ASE colour book block ${block} has unknown colour type ${colorType}`);
  const kind = colorType === 1 ? 'spot' : 'process';
  const global = colorType !== 2;
  const base = {
    name: name || 'Imported swatch',
    kind,
    global,
    ...(group ? { group } : {}),
  } as const;
  switch (model) {
    case 'RGB ':
      return {
        ...base,
        colorMode: 'rgb',
        values: raw.map((v) => Math.round(clamp01(v) * 255)),
      };
    case 'CMYK':
      return { ...base, colorMode: 'cmyk', values: raw.map((v) => round2(clamp01(v) * 100)) };
    case 'LAB ':
      // ASE Lab: L is 0-1, a/b are already in Lab units (-128..127).
      return {
        ...base,
        colorMode: 'lab',
        values: [round2(clamp01(raw[0] ?? 0) * 100), round2(raw[1] ?? 0), round2(raw[2] ?? 0)],
      };
    default:
      // ASE gray: 1 is white, 0 is black; Dockflow grayscale is K percent.
      return {
        ...base,
        colorMode: 'grayscale',
        values: [round2((1 - clamp01(raw[0] ?? 0)) * 100)],
      };
  }
}
