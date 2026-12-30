import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
=======
import { batchPlan } from '@dockflow/plugin-cad/functions/batch-plan';
>>>>>>> origin/agent/fix-final-devtools
import { addEntry } from '@dockflow/plugin-vector/functions/illustrator/add-entry';
import { autoSlices } from '@dockflow/plugin-vector/functions/illustrator/auto-slices';
import { batchAdvance } from '@dockflow/plugin-vector/functions/illustrator/batch-advance';
import { batchCancel } from '@dockflow/plugin-vector/functions/illustrator/batch-cancel';
<<<<<<< HEAD
import { batchPlan } from '@dockflow/plugin-vector/functions/illustrator/batch-plan';
=======
>>>>>>> origin/agent/fix-final-devtools
import { batchProgress } from '@dockflow/plugin-vector/functions/illustrator/batch-progress';
import { colourTable } from '@dockflow/plugin-vector/functions/illustrator/colour-table';
import { deleteEntry } from '@dockflow/plugin-vector/functions/illustrator/delete-entry';
import { divideSlice } from '@dockflow/plugin-vector/functions/illustrator/divide-slice';
import { editEntryColour } from '@dockflow/plugin-vector/functions/illustrator/edit-entry-colour';
import { createDocument } from '@dockflow/plugin-vector/functions/illustrator/model';
import { pdfLinkAnnotationDict } from '@dockflow/plugin-vector/functions/illustrator/pdf-link-annotation-dict';
import { pdfLinkAnnotations } from '@dockflow/plugin-vector/functions/illustrator/pdf-link-annotations';
import { remapToTable } from '@dockflow/plugin-vector/functions/illustrator/remap-to-table';
import { setEntryLocked } from '@dockflow/plugin-vector/functions/illustrator/set-entry-locked';
import { setSliceOptions } from '@dockflow/plugin-vector/functions/illustrator/set-slice-options';
import { sliceFromDrag } from '@dockflow/plugin-vector/functions/illustrator/slice-from-drag';
import { sortColourTable } from '@dockflow/plugin-vector/functions/illustrator/sort-colour-table';
import { webSafeEntry } from '@dockflow/plugin-vector/functions/illustrator/web-safe-entry';

const docWithSlice = () => {
  const doc = createDocument('Web');
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  doc.slices = [
    {
      id: 's1',
      name: 'Hero',
      x: board.x,
      y: board.y,
      width: 200,
      height: 100,
      type: 'image',
      url: 'https://example.com',
    },
  ];
  return doc;
};

describe('vector web depth §22', () => {
  test('slice tool drag normalises direction, snaps to artboard, rejects clicks', () => {
    const doc = docWithSlice();
    const board = doc.artboards[0];
    if (!board) throw new Error('board');
    const slice = sliceFromDrag(
      doc,
      { x: board.x + 303, y: board.y + 202 },
      { x: board.x + 2, y: board.y + 3 },
    );
    expect(slice?.x).toBe(board.x);
    expect(slice?.y).toBe(board.y);
    expect(slice?.width).toBe(303);
    expect(slice?.name).toBe('Slice 2');
    expect(sliceFromDrag(doc, { x: 10, y: 10 }, { x: 12, y: 12 })).toBeNull();
  });

  test('slice options and divide', () => {
    const doc = setSliceOptions(docWithSlice(), 's1', { url: 'https://a.b', altText: 'Hero' });
    expect(doc.slices[0]?.altText).toBe('Hero');
    const divided = divideSlice(doc, 's1', 2, 4);
    expect(divided.slices).toHaveLength(8);
    expect(divided.slices[0]?.width).toBe(50);
    expect(divided.slices[7]?.name).toBe('Hero 2-4');
  });

  test('auto slices complement user slices', () => {
    const autos = autoSlices(docWithSlice());
    expect(autos.length).toBeGreaterThan(0);
    const covered = autos.some((a) => a.x === 0 && a.y === 0 && a.width <= 200 && a.height <= 100);
    expect(covered).toBe(false);
  });

  test('colour table editing respects locks', () => {
    let table = colourTable(['#ff0000', '#00ff00', '#0000ff'], { '#ff0000': 9 });
    table = setEntryLocked(table, '#ff0000', true);
    expect(editEntryColour(table, '#ff0000', '#123456').applied).toBe(false);
    expect(editEntryColour(table, '#00ff00', '#123456').applied).toBe(true);
    expect(deleteEntry(table, '#ff0000')).toHaveLength(3);
    expect(deleteEntry(table, '#00ff00')).toHaveLength(2);
    table = addEntry(table, '#abcdef');
    expect(table.find((e) => e.colour === '#abcdef')?.locked).toBe(true);
    expect(sortColourTable(table, 'popularity')[0]?.colour).toBe('#ff0000');
    const snapped = webSafeEntry(colourTable(['#fe0102']), '#fe0102');
    expect(snapped.table[0]?.colour).toBe('#ff0000');
    expect(remapToTable(['#f01010'], colourTable(['#ff0000', '#0000ff']))['#f01010']).toBe(
      '#ff0000',
    );
  });

  test('pdf link annotations flip into page space', () => {
    const doc = docWithSlice();
    const annotations = pdfLinkAnnotations(doc);
    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.source).toBe('slice');
    const board = doc.artboards[0];
    if (!board) throw new Error('board');
    expect(annotations[0]?.rect[3]).toBe(board.height);
    expect(
      pdfLinkAnnotationDict(
        annotations[0] ?? { url: '', rect: [0, 0, 1, 1], source: 'slice', name: '' },
      ),
    ).toContain('/Subtype /Link');
  });

  test('batch progress state machine', () => {
    let items = batchPlan([
      { filename: 'a.png', bytes: 100 },
      { filename: 'b.png', bytes: 300 },
    ]);
    expect(batchProgress(items).percent).toBe(0);
    items = batchAdvance(items);
    expect(items[0]?.state).toBe('running');
    items = batchAdvance(items, { ok: true, bytes: 100 });
    items = batchAdvance(items);
    const progress = batchProgress(items);
    expect(progress.percent).toBe(50);
    expect(progress.bytesDone).toBe(100);
    items = batchCancel(items);
    expect(batchProgress(items).cancelled).toBe(true);
    expect(batchProgress(items).finished).toBe(true);
  });
});
