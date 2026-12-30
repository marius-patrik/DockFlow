import { describe, expect, test } from 'bun:test';
import { parseAseSwatchLibrary } from '@dockflow/plugin-vector/functions/illustrator/ase-swatch-library';
import { importAseSwatchLibrary } from '@dockflow/plugin-vector/functions/illustrator/colour-system';
import { importAseColourBook } from '@dockflow/plugin-vector/functions/illustrator/import-ase-colour-book';
import { createDocument } from '@dockflow/plugin-vector/functions/illustrator/model';

/** Build a minimal .ase colour book in memory (no licensed data). */
function aseBook(blocks: Uint8Array[]): Uint8Array {
  const header = new Uint8Array(12);
  const view = new DataView(header.buffer);
  header.set([0x41, 0x53, 0x45, 0x46]); // ASEF
  view.setUint16(4, 1);
  view.setUint16(6, 0);
  view.setUint32(8, blocks.length);
  const total = header.length + blocks.reduce((sum, block) => sum + block.length, 0);
  const out = new Uint8Array(total);
  out.set(header);
  let offset = header.length;
  for (const block of blocks) {
    out.set(block, offset);
    offset += block.length;
  }
  return out;
}

function nameBytes(name: string): Uint8Array {
  const bytes = new Uint8Array(2 + (name.length + 1) * 2);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, name.length + 1);
  for (let i = 0; i < name.length; i++) view.setUint16(2 + i * 2, name.charCodeAt(i));
  return bytes;
}

function block(type: number, body: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(6 + body.length);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, type);
  view.setUint32(2, body.length);
  bytes.set(body, 6);
  return bytes;
}

function colour(name: string, model: string, values: number[], type: number): Uint8Array {
  const namePart = nameBytes(name);
  const body = new Uint8Array(namePart.length + 4 + values.length * 4 + 2);
  const view = new DataView(body.buffer);
  body.set(namePart);
  for (let i = 0; i < 4; i++) body[namePart.length + i] = model.charCodeAt(i);
  values.forEach((value, i) => {
    view.setFloat32(namePart.length + 4 + i * 4, value);
  });
  view.setUint16(namePart.length + 4 + values.length * 4, type);
  return block(0x0001, body);
}

describe('ASE licensed colour book import (PLAN row 30)', () => {
  test('spot Lab, CMYK, RGB and gray entries parse into Dockflow units with groups', () => {
    const book = aseBook([
      block(0xc001, nameBytes('My licensed book')),
      colour('Spot Red', 'LAB ', [0.48, 68, 54], 1),
      colour('Process Cyan', 'CMYK', [1, 0, 0, 0], 2),
      block(0xc002, new Uint8Array(0)),
      colour('Global Blue', 'RGB ', [0, 0.5, 1], 0),
      colour('Half Gray', 'GRAY', [0.5], 2),
    ]);
    const entries = parseAseSwatchLibrary(book);
    expect(entries).toEqual([
      {
        name: 'Spot Red',
        group: 'My licensed book',
        kind: 'spot',
        global: true,
        colorMode: 'lab',
        values: [48, 68, 54],
      },
      {
        name: 'Process Cyan',
        group: 'My licensed book',
        kind: 'process',
        global: false,
        colorMode: 'cmyk',
        values: [100, 0, 0, 0],
      },
      {
        name: 'Global Blue',
        kind: 'process',
        global: true,
        colorMode: 'rgb',
        values: [0, 128, 255],
      },
      { name: 'Half Gray', kind: 'process', global: false, colorMode: 'grayscale', values: [50] },
    ]);
  });

  test('import preserves exact spot definition, dedupes on re-import', () => {
    const book = aseBook([colour('Spot Red', 'LAB ', [0.48, 68, 54], 1)]);
    const imported = importAseSwatchLibrary(createDocument('x'), book, 'My licensed book');
    const spot = imported.swatches.find((swatch) => swatch.name === 'Spot Red');
    expect(spot?.kind).toBe('spot');
    expect(spot?.global).toBe(true);
    expect(spot?.colorMode).toBe('lab');
    expect(spot?.values).toEqual([48, 68, 54]);
    expect(spot?.library).toBe('My licensed book');
    const again = importAseSwatchLibrary(imported, book, 'My licensed book');
    expect(again.swatches.length).toBe(imported.swatches.length);
  });

  test('bad signature, truncation and unknown model refuse by name', () => {
    expect(() => parseAseSwatchLibrary(new Uint8Array([1, 2, 3]))).toThrow(/truncated/);
    const notAse = aseBook([]);
    notAse[0] = 0x58;
    expect(() => parseAseSwatchLibrary(notAse)).toThrow(/Not an ASE/);
    const truncated = aseBook([colour('Spot Red', 'LAB ', [0.48, 68, 54], 1)]).slice(0, 20);
    expect(() => parseAseSwatchLibrary(truncated)).toThrow(/truncated/);
    const unknown = aseBook([colour('Mystery', 'XYZ ', [0, 0, 0], 2)]);
    expect(() => parseAseSwatchLibrary(unknown)).toThrow(/unknown colour model/);
  });
  test('panel file-picker import names the library from the file and counts additions', () => {
    const book = aseBook([
      colour('Spot Red', 'LAB ', [0.48, 68, 54], 1),
      colour('Process Cyan', 'CMYK', [1, 0, 0, 0], 2),
    ]);
    const first = importAseColourBook(createDocument('x'), 'My Licensed Book.ase', book);
    expect(first.libraryName).toBe('My Licensed Book');
    expect(first.added).toBe(2);
    const imported = first.document.swatches.filter(
      (swatch) => swatch.library === 'My Licensed Book',
    );
    expect(imported.map((swatch) => swatch.name)).toEqual(['Spot Red', 'Process Cyan']);
    const second = importAseColourBook(first.document, 'My Licensed Book.ase', book);
    expect(second.added).toBe(0);
    expect(() =>
      importAseColourBook(createDocument('x'), 'broken.ase', new Uint8Array([1])),
    ).toThrow(/truncated/);
  });
});
