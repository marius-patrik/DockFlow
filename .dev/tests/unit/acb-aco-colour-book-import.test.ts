import { describe, expect, test } from 'bun:test';
import { parseAcbSwatchLibrary } from '@dockflow/plugin-vector/functions/illustrator/acb-swatch-library';
import { parseAcoSwatchLibrary } from '@dockflow/plugin-vector/functions/illustrator/aco-swatch-library';
import {
  importAcbSwatchLibrary,
  importAcoSwatchLibrary,
} from '@dockflow/plugin-vector/functions/illustrator/colour-system';
import { importColourBook } from '@dockflow/plugin-vector/functions/illustrator/import-ase-colour-book';
import { createDocument } from '@dockflow/plugin-vector/functions/illustrator/model';

/** Build a minimal .acb colour book in memory (no licensed data). */
function acbString(text: string): Uint8Array {
  const bytes = new Uint8Array(4 + text.length * 2);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, text.length);
  for (let i = 0; i < text.length; i++) view.setUint16(4 + i * 2, text.charCodeAt(i));
  return bytes;
}

function acbBook(options: {
  title: string;
  prefix?: string;
  suffix?: string;
  colorSpace: number;
  records: { name: string; components: number[] }[];
  trailer?: string;
}): Uint8Array {
  const parts: Uint8Array[] = [];
  const header = new Uint8Array(8);
  const headerView = new DataView(header.buffer);
  header.set([0x38, 0x42, 0x43, 0x42]); // 8BCB
  headerView.setUint16(4, 1);
  headerView.setUint16(6, 0x0bb8);
  parts.push(
    header,
    acbString(options.title),
    acbString(options.prefix ?? ''),
    acbString(options.suffix ?? ''),
    acbString(''),
  );
  const counts = new Uint8Array(8);
  const countsView = new DataView(counts.buffer);
  countsView.setUint16(0, options.records.length);
  countsView.setUint16(2, 6);
  countsView.setUint16(4, 0);
  countsView.setUint16(6, options.colorSpace);
  parts.push(counts);
  for (const record of options.records) {
    parts.push(acbString(record.name));
    const body = new Uint8Array(6 + record.components.length);
    body.set([...'CODE  '].map((char) => char.charCodeAt(0)));
    body.set(record.components, 6);
    parts.push(body);
  }
  if (options.trailer) {
    parts.push(new Uint8Array([...options.trailer].map((char) => char.charCodeAt(0))));
  }
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Build one .aco section (v2 records carry UTF-16 names). */
function acoSection(
  version: 1 | 2,
  colours: { colorSpace: number; components: number[]; name?: string }[],
): Uint8Array {
  const parts: Uint8Array[] = [];
  const header = new Uint8Array(4);
  const headerView = new DataView(header.buffer);
  headerView.setUint16(0, version);
  headerView.setUint16(2, colours.length);
  parts.push(header);
  for (const colour of colours) {
    const body = new Uint8Array(10);
    const view = new DataView(body.buffer);
    view.setUint16(0, colour.colorSpace);
    colour.components.forEach((value, i) => {
      view.setUint16(2 + i * 2, value & 0xffff);
    });
    parts.push(body);
    if (version === 2) {
      const name = `${colour.name ?? ''}\0`;
      const nameBytes = new Uint8Array(4 + name.length * 2);
      const nameView = new DataView(nameBytes.buffer);
      nameView.setUint32(0, name.length);
      for (let i = 0; i < name.length; i++) nameView.setUint16(4 + i * 2, name.charCodeAt(i));
      parts.push(nameBytes);
    }
  }
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

describe('ACB licensed colour book import', () => {
  test('spot Lab book: localised title/prefix/suffix unwrap, padding record skipped', () => {
    const book = acbBook({
      title: '$$$/colorbook/MY/title=My Licensed Book',
      prefix: '$$$/colorbook/MY/prefix=MY ',
      suffix: '$$$/colorbook/MY/postfix= ^R',
      colorSpace: 7,
      records: [
        { name: 'Red 1', components: [122, 196, 182] },
        { name: '', components: [0, 128, 128] },
      ],
      trailer: 'spflspot',
    });
    const parsed = parseAcbSwatchLibrary(book);
    expect(parsed.title).toBe('My Licensed Book');
    expect(parsed.entries).toEqual([
      {
        name: 'MY Red 1 ®',
        group: 'My Licensed Book',
        kind: 'spot',
        global: true,
        colorMode: 'lab',
        values: [47.84, 68, 54],
      },
    ]);
    const imported = importAcbSwatchLibrary(createDocument('x'), book);
    const spot = imported.swatches.find((swatch) => swatch.name === 'MY Red 1 ®');
    expect(spot?.kind).toBe('spot');
    expect(spot?.colorMode).toBe('lab');
    expect(spot?.values).toEqual([47.84, 68, 54]);
    expect(spot?.library).toBe('My Licensed Book');
  });

  test('process CMYK and trailer-less RGB books convert inverted/byte values', () => {
    const cmyk = parseAcbSwatchLibrary(
      acbBook({
        title: 'Process Book',
        colorSpace: 2,
        records: [{ name: 'Cyan', components: [0, 255, 255, 255] }],
        trailer: 'spflproc',
      }),
    );
    expect(cmyk.entries).toEqual([
      {
        name: 'Cyan',
        group: 'Process Book',
        kind: 'process',
        global: false,
        colorMode: 'cmyk',
        values: [100, 0, 0, 0],
      },
    ]);
    const rgb = parseAcbSwatchLibrary(
      acbBook({
        title: 'RGB Book',
        colorSpace: 0,
        records: [{ name: 'Orange', components: [255, 128, 0] }],
      }),
    );
    expect(rgb.entries[0]).toMatchObject({
      kind: 'spot',
      global: true,
      colorMode: 'rgb',
      values: [255, 128, 0],
    });
  });

  test('bad signature, unknown colour space and truncation refuse by name', () => {
    expect(() => parseAcbSwatchLibrary(new Uint8Array([1, 2, 3]))).toThrow(/truncated/);
    const notAcb = acbBook({ title: 'x', colorSpace: 0, records: [] });
    notAcb[0] = 0x58;
    expect(() => parseAcbSwatchLibrary(notAcb)).toThrow(/Not an ACB/);
    const unknown = acbBook({ title: 'x', colorSpace: 1, records: [] });
    expect(() => parseAcbSwatchLibrary(unknown)).toThrow(/unknown colour space 1/);
    const truncated = acbBook({
      title: 'x',
      colorSpace: 7,
      records: [{ name: 'Red', components: [1, 2, 3] }],
    }).slice(0, -2);
    expect(() => parseAcbSwatchLibrary(truncated)).toThrow(/truncated/);
  });
});

describe('ACO swatch library import', () => {
  test('named v2 section wins over v1 and every defined space converts', () => {
    const colours = [
      { colorSpace: 0, components: [65535, 32768, 0, 0], name: 'Orange' },
      { colorSpace: 1, components: [0, 65535, 65535, 0], name: 'HSB Red' },
      { colorSpace: 2, components: [0, 65535, 65535, 65535], name: 'Cyan' },
      { colorSpace: 7, components: [4800, 6800, 5400, 0], name: 'Lab Red' },
      { colorSpace: 7, components: [9700, -500 & 0xffff, -500 & 0xffff, 0], name: 'Pale' },
      { colorSpace: 8, components: [7500, 0, 0, 0], name: '75% Gray' },
    ];
    const book = concat(acoSection(1, colours), acoSection(2, colours));
    expect(parseAcoSwatchLibrary(book)).toEqual([
      { name: 'Orange', kind: 'process', global: false, colorMode: 'rgb', values: [255, 128, 0] },
      { name: 'HSB Red', kind: 'process', global: false, colorMode: 'hsb', values: [0, 100, 100] },
      {
        name: 'Cyan',
        kind: 'process',
        global: false,
        colorMode: 'cmyk',
        values: [100, 0, 0, 0],
      },
      { name: 'Lab Red', kind: 'process', global: false, colorMode: 'lab', values: [48, 68, 54] },
      { name: 'Pale', kind: 'process', global: false, colorMode: 'lab', values: [97, -5, -5] },
      {
        name: '75% Gray',
        kind: 'process',
        global: false,
        colorMode: 'grayscale',
        values: [75],
      },
    ]);
    const imported = importAcoSwatchLibrary(createDocument('x'), book, 'My Swatches');
    expect(imported.swatches.filter((swatch) => swatch.library === 'My Swatches')).toHaveLength(6);
  });

  test('v1-only book imports with generated names', () => {
    const book = acoSection(1, [{ colorSpace: 0, components: [65535, 0, 0, 0] }]);
    expect(parseAcoSwatchLibrary(book)).toEqual([
      {
        name: 'Imported swatch 1',
        kind: 'process',
        global: false,
        colorMode: 'rgb',
        values: [255, 0, 0],
      },
    ]);
  });

  test('licensed reference spaces, bad version and truncation refuse by name', () => {
    const pantone = acoSection(2, [{ colorSpace: 3, components: [1, 0, 0, 0], name: 'Ref' }]);
    expect(() => parseAcoSwatchLibrary(pantone)).toThrow(/licensed Pantone book/);
    const unknown = acoSection(1, [{ colorSpace: 99, components: [0, 0, 0, 0] }]);
    expect(() => parseAcoSwatchLibrary(unknown)).toThrow(/unknown colour space 99/);
    const badVersion = acoSection(1, []);
    new DataView(badVersion.buffer).setUint16(0, 3);
    expect(() => parseAcoSwatchLibrary(badVersion)).toThrow(/unsupported version 3/);
    expect(() => parseAcoSwatchLibrary(new Uint8Array([0, 1]))).toThrow(/truncated/);
    const truncatedName = acoSection(2, [
      { colorSpace: 0, components: [0, 0, 0, 0], name: 'Long name' },
    ]).slice(0, -4);
    expect(() => parseAcoSwatchLibrary(truncatedName)).toThrow(/truncated/);
  });
});

describe('colour book panel dispatch', () => {
  test('acb library name comes from the book title, aco from the file, re-import dedupes', () => {
    const acb = acbBook({
      title: 'My Licensed Book',
      colorSpace: 7,
      records: [{ name: 'Red 1', components: [122, 196, 182] }],
      trailer: 'spflspot',
    });
    const first = importColourBook(createDocument('x'), 'whatever.acb', acb);
    expect(first.libraryName).toBe('My Licensed Book');
    expect(first.added).toBe(1);
    expect(importColourBook(first.document, 'whatever.acb', acb).added).toBe(0);

    const aco = acoSection(2, [{ colorSpace: 0, components: [65535, 0, 0, 0], name: 'Red' }]);
    const fromAco = importColourBook(createDocument('x'), 'My Swatches.aco', aco);
    expect(fromAco.libraryName).toBe('My Swatches');
    expect(fromAco.added).toBe(1);
    expect(fromAco.document.swatches.find((swatch) => swatch.library === 'My Swatches')?.name).toBe(
      'Red',
    );

    expect(() => importColourBook(createDocument('x'), 'book.xyz', aco)).toThrow(
      /Unsupported colour book file/,
    );
  });
});
