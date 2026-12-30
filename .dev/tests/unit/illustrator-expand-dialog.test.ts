import { describe, expect, test } from 'bun:test';
import { createGradientMesh } from '@dockflow/plugin-vector/functions/illustrator/create-gradient-mesh';
import {
  applyExpand,
  expandDialogToggles,
  previewExpand,
} from '../../../plugins/vector/functions/illustrator/expand-dialog';
import {
  createDocument,
  defaultAppearance,
  fillItem,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';

const rect = (id: string, appearance = defaultAppearance()): VectorNode => ({
  kind: 'path',
  id,
  name: id,
  subpaths: [
    {
      closed: true,
      anchors: [
        { point: { x: 0, y: 0 } },
        { point: { x: 100, y: 0 } },
        { point: { x: 100, y: 50 } },
        { point: { x: 0, y: 50 } },
      ],
    },
  ],
  appearance,
  visible: true,
  locked: false,
});

const gradientPaint = {
  type: 'gradient' as const,
  gradientType: 'linear' as const,
  angle: 0,
  aspectRatio: 1,
  stops: [
    { offset: 0, color: '#000000', opacity: 1 },
    { offset: 1, color: '#ffffff', opacity: 1 },
  ],
};

const docWith = (...nodes: VectorNode[]): VectorDocument => {
  const doc = createDocument('expand');
  doc.nodes = nodes;
  return doc;
};

describe('expand dialog toggles', () => {
  test('availability and defaults follow the selection', () => {
    const toggles = expandDialogToggles(docWith(rect('a')), ['a']);
    expect(toggles.map((t) => [t.key, t.available, t.defaultChecked])).toEqual([
      ['fill', true, true],
      ['stroke', true, true],
      ['gradient', false, false],
      ['mesh', false, false],
    ]);
    expect(toggles[2]?.disabledReason).toContain('no gradient fill');
  });
});

describe('previewExpand', () => {
  test('plans fill+stroke separation without mutating', () => {
    const doc = docWith(rect('a'));
    const before = JSON.stringify(doc);
    const result = previewExpand(doc, ['a']);
    expect(result.ok).toBe(true);
    expect(result.plan).toEqual([
      {
        nodeId: 'a',
        name: 'a',
        actions: ['stroke outlined to filled path', 'fill separated'],
        resultCount: 2,
      },
    ]);
    expect(result.resultIds).toEqual([]);
    expect(JSON.stringify(doc)).toBe(before);
  });

  test('invalid counts and empty toggle set are named errors', () => {
    const doc = docWith(rect('a'));
    expect(previewExpand(doc, ['a'], { specifyObjects: 1 }).errors.join()).toContain(
      'Specify objects must be a whole number from 2 to 256',
    );
    expect(previewExpand(doc, ['a'], { fill: false, stroke: false }).errors.join()).toContain(
      'no Expand toggle is checked',
    );
    expect(previewExpand(doc, []).errors.join()).toContain('nothing selected');
    expect(previewExpand(doc, ['nope']).errors.join()).toContain('no object with id "nope"');
  });

  test('ignored fields warn instead of silently dropping', () => {
    const result = previewExpand(docWith(rect('a')), ['a'], {
      specifyObjects: 8,
      meshRows: 4,
    });
    expect(result.ok).toBe(true);
    expect(result.warnings.join()).toContain('Specify objects is ignored');
    expect(result.warnings.join()).toContain('Mesh rows/columns are ignored');
    expect(result.warnings.join()).not.toContain('Gradient is checked');
  });
});

describe('applyExpand', () => {
  test('fill and stroke become separate stacked path objects', () => {
    const result = applyExpand(docWith(rect('a')), ['a']);
    expect(result.ok).toBe(true);
    expect(result.document.nodes.map((n) => n.name)).toEqual(['a fill', 'a stroke']);
    const [fill, stroke] = result.document.nodes;
    expect(fill?.appearance.items.map((i) => i.kind)).toEqual(['fill']);
    // Outlined stroke is a filled path carrying the stroke paint.
    expect(stroke?.appearance.items[0]?.kind).toBe('fill');
    expect(stroke?.appearance.items[0]?.paint).toEqual({ type: 'solid', color: '#1c1c1e' });
    if (stroke?.kind === 'path') {
      expect(stroke.subpaths[0]?.closed).toBe(true);
      expect(stroke.subpaths[0]?.anchors.length).toBeGreaterThan(4);
    } else throw new Error('stroke result is not a path');
    expect(result.resultIds).toHaveLength(2);
  });

  test('stroke-only keeps the fill on a residual object beneath', () => {
    const result = applyExpand(docWith(rect('a')), ['a'], { fill: false, stroke: true });
    expect(result.document.nodes.map((n) => n.name)).toEqual(['a', 'a stroke']);
    expect(result.document.nodes[0]?.appearance.items.map((i) => i.kind)).toEqual(['fill']);
  });

  test('gradient expands to specified band objects, stroke residual on top', () => {
    const node = rect('g', {
      items: [strokeItem({ type: 'solid', color: '#ff0000' }, 2), fillItem(gradientPaint)],
      opacity: 1,
    });
    const result = applyExpand(docWith(node), ['g'], {
      fill: false,
      stroke: false,
      gradient: true,
      specifyObjects: 4,
    });
    expect(result.ok).toBe(true);
    expect(result.plan[0]?.actions).toContain('gradient to 4 objects');
    // 4 band groups + residual stroke object.
    expect(result.document.nodes).toHaveLength(5);
    expect(result.document.nodes.at(-1)?.name).toBe('g');
    expect(result.document.nodes.at(-1)?.appearance.items.map((i) => i.kind)).toEqual(['stroke']);
    const band = result.document.nodes[0];
    if (band?.kind === 'group') {
      // Band ring carries only its solid band fill, not the stroke.
      expect(band.children[0]?.appearance.items.map((i) => i.kind)).toEqual(['fill']);
    } else throw new Error('band is not a group');
  });

  test('gradient expands to a live gradient mesh object', () => {
    const node = rect('g', { items: [fillItem(gradientPaint)], opacity: 1 });
    const result = applyExpand(docWith(node), ['g'], {
      gradient: true,
      gradientMode: 'mesh',
      meshRows: 3,
      meshCols: 2,
    });
    expect(result.ok).toBe(true);
    const mesh = result.document.nodes[0];
    const paint = mesh?.appearance.items[0]?.paint;
    expect(paint?.type).toBe('gradient');
    if (paint?.type === 'gradient') {
      expect(paint.gradientType).toBe('mesh');
      expect(paint.mesh?.rows).toBe(3);
      expect(paint.mesh?.cols).toBe(2);
    }
  });

  test('mesh expands to cell objects', () => {
    const node = rect('m', {
      items: [fillItem(createGradientMesh(gradientPaint, 2, 3))],
      opacity: 1,
    });
    const result = applyExpand(docWith(node), ['m'], { mesh: true });
    expect(result.ok).toBe(true);
    expect(result.plan[0]?.actions).toContain('mesh to 6 cell objects');
    expect(result.document.nodes).toHaveLength(6);
    expect(result.document.nodes.every((n) => n.appearance.items[0]?.paint.type === 'solid')).toBe(
      true,
    );
  });

  test('object opacity wraps separated items in one group', () => {
    const node = rect('a', { ...defaultAppearance(), opacity: 0.5 });
    const result = applyExpand(docWith(node), ['a']);
    expect(result.document.nodes).toHaveLength(1);
    const group = result.document.nodes[0];
    expect(group?.kind).toBe('group');
    expect(group?.appearance.opacity).toBe(0.5);
    if (group?.kind === 'group') expect(group.children).toHaveLength(2);
    expect(result.plan[0]?.resultCount).toBe(1);
  });

  test('plain group expands its contents in place', () => {
    const group: VectorNode = {
      kind: 'group',
      id: 'grp',
      name: 'grp',
      children: [rect('a'), rect('b')],
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
    };
    const result = applyExpand(docWith(group), ['grp', 'a']);
    expect(result.ok).toBe(true);
    expect(result.warnings.join()).toContain('already covered');
    const expanded = result.document.nodes[0];
    if (expanded?.kind === 'group') {
      expect(expanded.children.map((n) => n.name)).toEqual([
        'a fill',
        'a stroke',
        'b fill',
        'b stroke',
      ]);
    } else throw new Error('group lost');
  });

  test('refusals are named and all-or-nothing', () => {
    const locked = { ...rect('locked'), locked: true };
    const doc = docWith(rect('a'), locked);
    const result = applyExpand(doc, ['a', 'locked']);
    expect(result.ok).toBe(false);
    expect(result.errors.join()).toContain('"locked" is locked');
    expect(result.document).toBe(doc);

    const symbol: VectorNode = {
      kind: 'symbol',
      id: 'sym',
      name: 'sym',
      symbolId: 's1',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
    };
    expect(applyExpand(docWith(symbol), ['sym']).errors.join()).toContain(
      'symbol instance; Expand Appearance before',
    );

    // Gradient toggle on a solid object: nothing it can expand.
    const solid = applyExpand(docWith(rect('a')), ['a'], {
      fill: false,
      stroke: false,
      gradient: true,
    });
    expect(solid.ok).toBe(false);
    expect(solid.errors.join()).toContain('nothing the checked toggles can expand');
  });
});
