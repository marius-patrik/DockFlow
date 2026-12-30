import { describe, expect, test } from 'bun:test';
import { alignRects } from '../../../packages/client/src/lib/document/align-rects';
import { applyPositionPreset } from '../../../packages/client/src/lib/document/apply-position-preset';
import { arrangeCssStyle } from '../../../packages/client/src/lib/document/arrange-css-style';
import { arrangeTypst } from '../../../packages/client/src/lib/document/arrange-typst';
import { collectDocumentObjects } from '../../../packages/client/src/lib/document/collect-document-objects';
import { defaultObjectArrange } from '../../../packages/client/src/lib/document/default-object-arrange';
import { distributeRects } from '../../../packages/client/src/lib/document/distribute-rects';
import { flipArrange } from '../../../packages/client/src/lib/document/flip-arrange';
import { groupObjects } from '../../../packages/client/src/lib/document/group-objects';
import { isDefaultArrange } from '../../../packages/client/src/lib/document/is-default-arrange';
import { moveZOrder } from '../../../packages/client/src/lib/document/move-z-order';
import { normalizeObjectArrange } from '../../../packages/client/src/lib/document/normalize-object-arrange';
import { resolveArrangeSize } from '../../../packages/client/src/lib/document/resolve-arrange-size';
import { rotateArrange } from '../../../packages/client/src/lib/document/rotate-arrange';
import { blockToTypst } from '../../../packages/server/src/tiptap-typst/block-to-typst';
import { parseTypstDocument } from '../../../packages/server/src/tiptap-typst/parse-typst-document';

describe('document arrange engine', () => {
  test('normalisation repairs junk to stock inline state', () => {
    expect(normalizeObjectArrange(null)).toEqual(defaultObjectArrange());
    expect(normalizeObjectArrange('junk')).toEqual(defaultObjectArrange());
    const repaired = normalizeObjectArrange({
      wrap: 'sideways',
      rotation: 450,
      distanceCm: { left: -3, right: 99 },
      wrapPoints: [{ x: 0, y: 0 }],
      groupId: 42,
    });
    expect(repaired.wrap).toBe('inline');
    expect(repaired.rotation).toBe(90);
    expect(repaired.distanceCm.left).toBe(0);
    expect(repaired.distanceCm.right).toBe(10);
    expect(repaired.wrapPoints).toEqual([]);
    expect(repaired.groupId).toBeNull();
    expect(isDefaultArrange(defaultObjectArrange())).toBe(true);
  });

  test('position presets set square wrap + margin alignment', () => {
    const arranged = applyPositionPreset(defaultObjectArrange(), 'top-right');
    expect(arranged.wrap).toBe('square');
    expect(arranged.horizontal).toEqual({ relativeTo: 'margin', align: 'right', offsetCm: 0 });
    expect(arranged.vertical.align).toBe('top');
    expect(applyPositionPreset(arranged, 'nope')).toEqual(arranged);
  });

  test('CSS: float side, shape-outside, behind/front, hidden', () => {
    const square = arrangeCssStyle({ wrap: 'square', horizontal: { align: 'right' } });
    expect(square).toContain('float:right');
    const tight = arrangeCssStyle({
      wrap: 'tight',
      wrapPoints: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
        { x: 0, y: 100 },
      ],
    });
    expect(tight).toContain('shape-outside:polygon(0% 0%,100% 50%,0% 100%)');
    const behind = arrangeCssStyle({ wrap: 'behind', zOrder: 2 });
    expect(behind).toContain('position:absolute');
    expect(behind).toContain('z-index:1');
    const front = arrangeCssStyle({ wrap: 'front', zOrder: 2 });
    expect(front).toContain('z-index:3');
    expect(arrangeCssStyle({ hidden: true, wrap: 'square' })).toContain('visibility:hidden');
    expect(arrangeCssStyle(null)).toBe('');
    expect(arrangeCssStyle({ wrap: 'top-bottom', horizontal: { align: 'centre' } })).toContain(
      'clear:both',
    );
  });

  test('Typst clauses per wrap mode', () => {
    expect(arrangeTypst({ wrap: 'square', horizontal: { align: 'right' } }, '[x]')).toContain(
      '#float(right',
    );
    expect(arrangeTypst({ wrap: 'behind', horizontal: { offsetCm: 2 } }, '[x]')).toContain(
      '#place(dx: 2cm',
    );
    expect(arrangeTypst({ hidden: true, wrap: 'square' }, '[x]')).toBe('');
    expect(arrangeTypst(null, '[x]')).toBe('[x]');
    expect(arrangeTypst({ rotation: 30, wrap: 'square' }, '[x]')).toContain('#rotate(30deg');
  });

  test('inventory collects every object kind in document order', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'hi' }] },
        { type: 'image', attrs: { alt: 'Cat' } },
        { type: 'documentShape', attrs: { shape: { text: 'Note' } } },
        { type: 'documentShape', attrs: { shape: { shapeId: 'oval' } } },
        { type: 'documentChart', attrs: {} },
        { type: 'table', content: [{ type: 'tableRow', content: [] }] },
        { type: 'documentDrawing', attrs: {} },
        { type: 'documentSmartArt', attrs: {} },
      ],
    };
    const objects = collectDocumentObjects(doc);
    expect(objects.map((o) => o.kind)).toEqual([
      'picture',
      'textbox',
      'shape',
      'chart',
      'table',
      'drawing',
      'smartart',
    ]);
    expect(objects[0]!.name).toContain('Cat');
    expect(collectDocumentObjects(null)).toEqual([]);
  });

  test('z-order moves reassign dense orders', () => {
    const objects = collectDocumentObjects({
      type: 'doc',
      content: [{ type: 'image' }, { type: 'image' }, { type: 'image' }],
    });
    const front = moveZOrder(objects, 0, 'front');
    expect(front.map((a) => a.zOrder)).toEqual([2, 0, 1]);
    const back = moveZOrder(objects, 2, 'back');
    expect(back.map((a) => a.zOrder)).toEqual([1, 2, 0]);
    const forward = moveZOrder(objects, 0, 'forward');
    expect(forward.map((a) => a.zOrder)).toEqual([1, 0, 2]);
  });

  test('group / ungroup / regroup', () => {
    const objects = collectDocumentObjects({
      type: 'doc',
      content: [{ type: 'image' }, { type: 'image' }, { type: 'image' }],
    });
    const grouped = groupObjects(objects, [0, 2], 'group');
    expect(grouped.groupId).toBeTruthy();
    expect(grouped.arranges[0]!.groupId).toBe(grouped.groupId);
    expect(grouped.arranges[1]!.groupId).toBeNull();
    const regrouped = groupObjects(objects, [1], 'regroup', grouped.groupId);
    expect(regrouped.arranges[1]!.groupId).toBe(grouped.groupId);
    const ungrouped = groupObjects(objects, [0, 2], 'ungroup');
    expect(ungrouped.arranges.every((a) => a.groupId === null)).toBe(true);
  });

  test('align to selected/page/margin and distribute', () => {
    const rects = [
      { index: 0, xCm: 0, yCm: 0, widthCm: 4, heightCm: 2 },
      { index: 1, xCm: 6, yCm: 3, widthCm: 2, heightCm: 2 },
      { index: 2, xCm: 12, yCm: 1, widthCm: 4, heightCm: 2 },
    ];
    expect(alignRects(rects, 'left', 'selected').get(1)?.xCm).toBe(0);
    expect(
      alignRects(rects, 'right', 'page', { widthCm: 21, heightCm: 29.7, marginCm: 2 }).get(0)?.xCm,
    ).toBe(17);
    expect(
      alignRects(rects, 'top', 'margin', { widthCm: 21, heightCm: 29.7, marginCm: 2 }).get(1)?.yCm,
    ).toBe(2);
    const distributed = distributeRects(rects, 'horizontal');
    // ends fixed 0..16, sizes 4+2+4=10, gaps (16-10)/2=3
    expect(distributed.get(0)?.xCm).toBe(0);
    expect(distributed.get(1)?.xCm).toBe(7);
    expect(distributed.get(2)?.xCm).toBe(12);
    expect(distributeRects(rects.slice(0, 2), 'vertical').get(1)?.yCm).toBe(3);
  });

  test('rotate, flip, size resolution with lock aspect + relative', () => {
    const base = defaultObjectArrange();
    expect(rotateArrange(base, 90).rotation).toBe(90);
    expect(rotateArrange({ ...base, rotation: 270 }, 90).rotation).toBe(0);
    expect(flipArrange(base, 'horizontal').flipH).toBe(true);
    const page = { widthCm: 21, heightCm: 29.7, marginCm: 2.5 };
    const relative = resolveArrangeSize(
      normalizeObjectArrange({ relativeWidth: { percent: 50, relativeTo: 'margin' } }),
      { widthCm: 8, heightCm: 4 },
      page,
    );
    expect(relative.widthCm).toBe(8);
    const locked = resolveArrangeSize(
      normalizeObjectArrange({ widthCm: 10, lockAspect: true }),
      { widthCm: 8, heightCm: 4 },
      page,
    );
    expect(locked).toEqual({ widthCm: 10, heightCm: 5 });
  });

  test('Typst round-trip carries arrange state on a shape', () => {
    const arrange = normalizeObjectArrange({
      wrap: 'square',
      horizontal: { relativeTo: 'margin', align: 'right', offsetCm: 0 },
      zOrder: 3,
      groupId: 'group-1',
    });
    const typst = blockToTypst(
      {
        type: 'documentShape',
        attrs: { shape: { shapeId: 'oval', text: 'Hi' }, arrange },
      } as never,
      new Set(),
      0,
    );
    expect(typst).toContain('// dockflow-arrange:');
    expect(typst).toContain('#float(right');
    const parsed = parseTypstDocument(typst);
    const block = parsed.doc.content?.[0];
    expect(block?.type).toBe('documentShape');
    expect(normalizeObjectArrange(block?.attrs?.arrange)).toEqual(arrange);
  });
});
