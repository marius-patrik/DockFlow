import { describe, expect, test } from 'bun:test';
import {
  createDocument,
  defaultAppearance,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { addPdfLinkAnnotations } from '@dockflow/plugin-vector/functions/illustrator/pdf-links';
import {
  addSliceFromDrag,
  advanceBatchProgress,
  applyColourTableEdits,
  colourTableRows,
  createBatchProgress,
  hyperlinkTargets,
  hyperlinkTargetsForBoard,
  normalizeHexColour,
  sliceFromDrag,
  updateSliceOptions,
} from '@dockflow/plugin-vector/functions/illustrator/web-export';
import { PDFArray, type PDFDict, PDFDocument, PDFName } from 'pdf-lib';

function linkedDoc() {
  const doc = createDocument('Links');
  doc.nodes = [
    {
      kind: 'shape',
      id: 'n1',
      name: 'Banner',
      shape: 'rect',
      x: 10,
      y: 20,
      width: 100,
      height: 50,
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
      hyperlink: 'https://example.com/banner',
      altText: 'Banner link',
    },
    {
      kind: 'shape',
      id: 'n2',
      name: 'Hidden',
      shape: 'rect',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      appearance: defaultAppearance(),
      visible: false,
      locked: false,
      hyperlink: 'https://example.com/hidden',
    },
  ];
  doc.slices = [
    {
      id: 's1',
      name: 'Nav',
      x: 700,
      y: 0,
      width: 200,
      height: 40,
      type: 'image',
      url: 'https://example.com/nav',
      altText: 'Nav slice',
    },
  ];
  return doc;
}

describe('vector slice 36: §22 web/export remainder', () => {
  test('slice tool drag: any direction, pixel snap, square, centre, click no-op', () => {
    const doc = createDocument('Slices');
    const slice = sliceFromDrag(doc, { x: 110.4, y: 90.6 }, { x: 10.2, y: 20.1 });
    expect(slice).toMatchObject({ x: 10, y: 20, width: 100, height: 71, type: 'image' });
    expect(sliceFromDrag(doc, { x: 5, y: 5 }, { x: 6, y: 6 })).toBeNull();
    expect(sliceFromDrag(doc, { x: 0, y: 0 }, { x: 30, y: 10 }, { square: true })).toMatchObject({
      width: 30,
      height: 30,
    });
    expect(
      sliceFromDrag(doc, { x: 100, y: 100 }, { x: 130, y: 120 }, { fromCentre: true }),
    ).toMatchObject({ x: 70, y: 80, width: 60, height: 40 });
    const added = addSliceFromDrag(doc, { x: 0, y: 0 }, { x: 50, y: 40 });
    expect(added.document.slices).toHaveLength(1);
    expect(added.slice?.name).toBe('Slice 1');
    expect(addSliceFromDrag(doc, { x: 0, y: 0 }, { x: 1, y: 1 }).document).toBe(doc);
  });

  test('slice options: url/alt/background/type/geometry clamp, name kept', () => {
    const doc = linkedDoc();
    const next = updateSliceOptions(doc, 's1', {
      url: 'https://example.com/new',
      altText: 'New alt',
      background: '#ffffff',
      type: 'html-text',
      x: 12.6,
      width: 0,
      name: '  ',
    });
    expect(next.slices[0]).toMatchObject({
      name: 'Nav',
      url: 'https://example.com/new',
      altText: 'New alt',
      background: '#ffffff',
      type: 'html-text',
      x: 13,
      width: 1,
    });
  });

  test('colour table edits: applied, locked refused, invalid/unknown reported', () => {
    expect(normalizeHexColour('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColour('nope')).toBeNull();
    const palette = ['#ff0000', '#00ff00'];
    const mapping = { '#fe0101': '#ff0000', '#01fe01': '#00ff00' };
    const result = applyColourTableEdits(
      palette,
      mapping,
      { '#ff0000': '#0000ff', '#00ff00': '#111111', bogus: '#222222', '#123456': '#333333' },
      ['#00ff00'],
    );
    expect(result.palette).toEqual(['#0000ff', '#00ff00']);
    expect(result.mapping['#fe0101']).toBe('#0000ff');
    expect(result.applied).toEqual([{ from: '#ff0000', to: '#0000ff' }]);
    expect(result.ignored.map((i) => i.reason).sort()).toEqual(['invalid', 'locked', 'unknown']);
    const rows = colourTableRows(palette, mapping, { '#ff0000': '#0000ff' }, ['#00ff00']);
    expect(rows[0]).toMatchObject({ colour: '#ff0000', editedTo: '#0000ff', sources: 1 });
    expect(rows[1]!.locked).toBe(true);
  });

  test('hyperlink targets: objects + slices, hidden skipped, board clip', () => {
    const doc = linkedDoc();
    const targets = hyperlinkTargets(doc);
    expect(targets.map((t) => t.id)).toEqual(['n1', 's1']);
    const clipped = hyperlinkTargetsForBoard(doc, doc.artboards[0]!);
    expect(clipped.find((t) => t.id === 's1')?.width).toBe(100);
    expect(hyperlinkTargetsForBoard(doc, { x: 2000, y: 2000, width: 10, height: 10 })).toHaveLength(
      0,
    );
  });

  test('PDF link annotations carry URI + alt contents', async () => {
    const doc = linkedDoc();
    const pdf = await PDFDocument.create();
    const board = doc.artboards[0]!;
    const page = pdf.addPage([board.width, board.height]);
    const count = addPdfLinkAnnotations(
      pdf,
      page,
      doc,
      board,
      (x) => x - board.x,
      (y) => board.height - (y - board.y),
    );
    expect(count).toBe(2);
    const reloaded = await PDFDocument.load(await pdf.save());
    const pdf2 = reloaded;
    const annots = pdf2.getPage(0).node.get(PDFName.of('Annots'));
    expect(annots).toBeInstanceOf(PDFArray);
    const entries = (annots as PDFArray).asArray().map((ref) => pdf2.context.lookup(ref));
    expect(entries).toHaveLength(2);
    const uris = entries.map((entry) => {
      const dict = entry as PDFDict;
      expect(dict.get(PDFName.of('Subtype'))?.toString()).toBe('/Link');
      const action = pdf2.context.lookup(dict.get(PDFName.of('A'))) as PDFDict;
      return action.get(PDFName.of('URI'))?.toString();
    });
    expect(uris.join(' ')).toContain('example.com/banner');
    expect(uris.join(' ')).toContain('example.com/nav');
  });

  test('batch progress reducer: percent reserves archiving, terminal sticky', () => {
    let state = createBatchProgress(4);
    expect(state).toMatchObject({ phase: 'queued', percent: 0 });
    state = advanceBatchProgress(state, { type: 'start-file', filename: 'a.png' });
    expect(state).toMatchObject({ phase: 'rendering', currentFile: 'a.png' });
    for (const name of ['a.png', 'b.png', 'c.png', 'd.png']) {
      state = advanceBatchProgress(state, { type: 'finish-file', filename: name, bytes: 100 });
    }
    expect(state).toMatchObject({ completed: 4, percent: 95, totalBytes: 400 });
    state = advanceBatchProgress(state, { type: 'archiving' });
    expect(state.phase).toBe('archiving');
    state = advanceBatchProgress(state, { type: 'done' });
    expect(state).toMatchObject({ phase: 'done', percent: 100 });
    expect(advanceBatchProgress(state, { type: 'failed', error: 'x' })).toBe(state);
    expect(createBatchProgress(0)).toMatchObject({ phase: 'done', percent: 100 });
    const failed = advanceBatchProgress(createBatchProgress(2), { type: 'failed', error: 'boom' });
    expect(failed).toMatchObject({ phase: 'failed', error: 'boom' });
  });
});
