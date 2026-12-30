import { describe, expect, test } from 'bun:test';
import {
  applyTextBoxGallery,
  applyWordArtStyle,
  BUILDING_BLOCKS,
  breakTextBoxLink,
  convertEmbeddedObject,
  dateTimeFieldToken,
  defaultEmbeddedObject,
  defaultSignatureLine,
  defaultWordArt,
  deleteBuildingBlock,
  dropCapAttrs,
  flowLinkedText,
  formatDateTime,
  horizontalLineObject,
  linkTextBoxes,
  normalizeBuildingBlock,
  normalizeDropCap,
  normalizeTextObject,
  resolveBuildingBlock,
  resolveDateTimeTokens,
  searchBuildingBlocks,
  signSignatureLine,
  TEXT_BOX_GALLERY,
  textBoxCapacity,
  textBoxChain,
  textObjectSvg,
  upsertBuildingBlock,
  WORDART_GALLERY,
} from '@dockflow/plugin-document/functions/insert-text';

describe('text object normalisation + galleries', () => {
  test('junk enums fall back, geometry clamps, colours validate', () => {
    const object = normalizeTextObject({
      kind: 'bogus',
      widthCm: 999,
      columns: 99,
      fill: 'red',
      wrap: 'sideways',
      signedAt: 'not a date',
    });
    expect(object.kind).toBe('textbox');
    expect(object.widthCm).toBe(40);
    expect(object.columns).toBe(4);
    expect(object.fill).toBe('#ffffff');
    expect(object.wrap).toBe('inline');
    expect(object.signedAt).toBeNull();
  });

  test('gallery entries build distinct boxes; wordart styles apply', () => {
    const textBoxGalleryIds = TEXT_BOX_GALLERY.map((entry) => entry.id);
    expect(new Set(textBoxGalleryIds).size).toBe(textBoxGalleryIds.length);
    expect([...textBoxGalleryIds].sort()).toEqual([
      'callout',
      'caption',
      'quote',
      'sidebar',
      'simple',
      'title',
      'two-column',
    ]);
    const sidebar = applyTextBoxGallery('sidebar');
    expect(sidebar.effect).toBe('shadow');
    expect(sidebar.widthCm).toBe(6);
    const wordartGalleryIds = WORDART_GALLERY.map((entry) => entry.id);
    expect(new Set(wordartGalleryIds).size).toBe(wordartGalleryIds.length);
    expect([...wordartGalleryIds].sort()).toEqual([
      'black-outline',
      'blue-gradient',
      'gold-bevel',
      'green-solid',
      'orange-gradient',
      'purple-glow',
      'red-shadow',
      'teal-reflection',
    ]);
    const art = applyWordArtStyle(defaultWordArt('Hello'), 'orange-gradient');
    expect(art.wordArtStyle).toBe('orange-gradient');
    expect(art.fill).toBe('#ed7d31');
  });

  test('svg renders textbox columns, wordart path, signature, object icon', () => {
    const box = normalizeTextObject({ text: 'Hello world', columns: 2 });
    expect(textObjectSvg(box)).toContain('Hello');
    const art = normalizeTextObject({
      kind: 'wordart',
      text: 'Arch',
      transform: 'arch-up',
    });
    expect(textObjectSvg(art)).toContain('textPath');
    const signature = signSignatureLine(
      { ...defaultSignatureLine(), signerName: 'Alex' },
      'Alex M',
      new Date('2026-12-27T12:00:00Z'),
    );
    expect(signature.signedAt).toBe('2026-12-27T12:00:00.000Z');
    expect(textObjectSvg(signature)).toContain('Alex M');
    const object = {
      ...defaultEmbeddedObject('spreadsheet'),
      displayAsIcon: true,
      fileName: 'a.xlsx',
    };
    expect(textObjectSvg(object)).toContain('a.xlsx');
    expect(convertEmbeddedObject(object, 'chart').objectType).toBe('chart');
  });
});

describe('linked text boxes', () => {
  test('link, chain order, cycle refusal, break', () => {
    const a = normalizeTextObject({ id: 'a', text: 'one' });
    const b = normalizeTextObject({ id: 'b', text: '' });
    const c = normalizeTextObject({ id: 'c', text: '' });
    let objects = linkTextBoxes([a, b, c], 'a', 'b');
    objects = linkTextBoxes(objects, 'b', 'c');
    expect(textBoxChain(objects, 'c').map((item) => item.id)).toEqual(['a', 'b', 'c']);
    // Already-linked ends and cycles are refused.
    expect(linkTextBoxes(objects, 'c', 'a')).toEqual(objects);
    expect(linkTextBoxes(objects, 'a', 'c')).toEqual(objects);
    const broken = breakTextBoxLink(objects, 'b');
    expect(textBoxChain(broken, 'a').map((item) => item.id)).toEqual(['a']);
    expect(broken.find((item) => item.id === 'c')?.previousId).toBeNull();
  });

  test('flow distributes head text by capacity and reports overflow', () => {
    const small = { widthCm: 3, heightCm: 1.2, fontSizePt: 11 };
    const a = normalizeTextObject({ id: 'a', text: 'word '.repeat(60).trim(), ...small });
    const b = normalizeTextObject({ id: 'b', text: '', ...small });
    const objects = linkTextBoxes([a, b], 'a', 'b');
    const flow = flowLinkedText(objects, 'a');
    expect(textBoxCapacity(a)).toBeGreaterThan(0);
    expect(flow.segments.a!.length).toBeLessThanOrEqual(flow.capacities.a!);
    expect(flow.segments.b!.length).toBeGreaterThan(0);
    expect(flow.overflow.length).toBeGreaterThan(0);
    const joined = `${flow.segments.a} ${flow.segments.b} ${flow.overflow}`;
    expect(joined.split('word').length).toBe(61);
  });
});

describe('quick parts / building blocks', () => {
  test('built-ins cover properties and fields; search folds diacritics', () => {
    expect(BUILDING_BLOCKS.some((item) => item.category === 'document-property')).toBe(true);
    expect(BUILDING_BLOCKS.some((item) => item.category === 'field')).toBe(true);
    const custom = normalizeBuildingBlock({
      name: 'Pozdrav',
      category: 'autotext',
      content: 'Dobrý deň',
    });
    const found = searchBuildingBlocks([...BUILDING_BLOCKS, custom], 'dobry');
    expect(found.map((item) => item.name)).toContain('Pozdrav');
    expect(
      searchBuildingBlocks(BUILDING_BLOCKS, '', 'field').every((i) => i.category === 'field'),
    ).toBe(true);
  });

  test('organizer upsert/delete keeps built-ins; resolve properties/fields', () => {
    let blocks = upsertBuildingBlock(BUILDING_BLOCKS, {
      id: 'mine',
      name: 'Mine',
      category: 'autotext',
      description: '',
      content: 'Hello {title}',
      builtIn: false,
    });
    expect(blocks.find((item) => item.id === 'mine')?.builtIn).toBe(false);
    blocks = upsertBuildingBlock(blocks, {
      id: 'mine',
      name: 'Mine 2',
      category: 'autotext',
      description: '',
      content: 'Changed',
      builtIn: false,
    });
    expect(blocks.filter((item) => item.id === 'mine')).toHaveLength(1);
    expect(deleteBuildingBlock(blocks, 'autotext-closing')).toHaveLength(blocks.length);
    expect(deleteBuildingBlock(blocks, 'mine').some((item) => item.id === 'mine')).toBe(false);
    const title = BUILDING_BLOCKS.find((item) => item.id === 'property-title');
    expect(title && resolveBuildingBlock(title, { title: 'Report' })).toBe('Report');
    const page = BUILDING_BLOCKS.find((item) => item.id === 'field-page');
    expect(page && resolveBuildingBlock(page, { page: 3 })).toBe('3');
  });
});

describe('date/time, drop cap, horizontal line', () => {
  test('formats localise; field token resolves on update', () => {
    const date = new Date('2026-12-27T14:30:05Z');
    expect(formatDateTime(date, 'date-iso')).toBe('2026-12-27');
    expect(formatDateTime(date, 'date-long', 'en-GB')).toContain('2026');
    expect(formatDateTime(date, 'date-long', 'sk-SK')).toContain('2026');
    expect(dateTimeFieldToken('bogus')).toBe('{datetime:date-long}');
    expect(resolveDateTimeTokens('On {datetime:date-iso}', date)).toBe('On 2026-12-27');
  });

  test('drop cap attrs round-trip through normalisation', () => {
    const attrs = dropCapAttrs({
      mode: 'in-margin',
      lines: 4,
      distanceCm: 0.5,
      fontFamily: 'Georgia',
    });
    expect(normalizeDropCap(attrs)).toEqual({
      mode: 'in-margin',
      lines: 4,
      distanceCm: 0.5,
      fontFamily: 'Georgia',
    });
    expect(normalizeDropCap({ dropCapMode: 'sideways' }).mode).toBeNull();
    expect(dropCapAttrs(null).dropCapMode).toBeNull();
  });

  test('horizontal line styles build thin filled boxes', () => {
    const line = horizontalLineObject('accent');
    expect(line.heightCm).toBe(0.3);
    expect(line.fill).toBe('#2f5597');
    expect(horizontalLineObject('double').outlineDash).toBe('double');
  });
});

describe('typst round-trip', () => {
  test('text object and drop cap survive serialize/parse', async () => {
    const { tiptapToTypst, typstToTiptap } = await import(
      '../../../packages/server/src/tiptap-typst'
    );
    const object = normalizeTextObject({
      id: 'box-1',
      kind: 'textbox',
      text: 'Linked note',
      columns: 2,
      nextId: 'box-2',
    });
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: {
            dropCapMode: 'dropped',
            dropCapLines: 4,
            dropCapDistanceCm: 0.5,
            dropCapFont: 'Georgia',
          },
          content: [{ type: 'text', text: 'Once upon a time' }],
        },
        { type: 'documentTextBox', attrs: { object } },
      ],
    };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    expect(source).toContain('// dockflow-text-object:');
    expect(source).toContain('drop-cap=dropped:4:0.5:Georgia');
    const back = typstToTiptap(source).doc as {
      content: Array<{ type: string; attrs?: Record<string, unknown> }>;
    };
    const paragraph = back.content.find((node) => node.type === 'paragraph');
    expect(paragraph?.attrs?.dropCapMode).toBe('dropped');
    expect(paragraph?.attrs?.dropCapLines).toBe(4);
    expect(paragraph?.attrs?.dropCapFont).toBe('Georgia');
    const restored = back.content.find((node) => node.type === 'documentTextBox');
    const restoredObject = normalizeTextObject(restored?.attrs?.object);
    expect(restoredObject.text).toBe('Linked note');
    expect(restoredObject.columns).toBe(2);
    expect(restoredObject.nextId).toBe('box-2');
  }, 60_000);
});
