import { describe, expect, test } from 'bun:test';
import { addAppearanceItem } from '@dockflow/plugin-vector/functions/illustrator/add-appearance-item';
import { appearanceRows } from '@dockflow/plugin-vector/functions/illustrator/appearance-rows';
import { GRAPHIC_STYLE_LIBRARIES } from '@dockflow/plugin-vector/functions/illustrator/appearance-stack';
import { appearanceTarget } from '@dockflow/plugin-vector/functions/illustrator/appearance-target';
import { applyGraphicStyleToNodes } from '@dockflow/plugin-vector/functions/illustrator/apply-graphic-style-to-nodes';
import { breakGraphicStyleLink } from '@dockflow/plugin-vector/functions/illustrator/break-graphic-style-link';
import { clearAppearance } from '@dockflow/plugin-vector/functions/illustrator/clear-appearance';
import { copyAppearanceRowToNode } from '@dockflow/plugin-vector/functions/illustrator/copy-appearance-row-to-node';
import { copyAppearanceToNode } from '@dockflow/plugin-vector/functions/illustrator/copy-appearance-to-node';
import { createGraphicStyle } from '@dockflow/plugin-vector/functions/illustrator/create-graphic-style';
import { deleteGraphicStyle } from '@dockflow/plugin-vector/functions/illustrator/delete-graphic-style';
import { documentDefaultAppearance } from '@dockflow/plugin-vector/functions/illustrator/document-default-appearance';
import { duplicateAppearanceItem } from '@dockflow/plugin-vector/functions/illustrator/duplicate-appearance-item';
import { duplicateAppearanceRow } from '@dockflow/plugin-vector/functions/illustrator/duplicate-appearance-row';
import { evaluateDocument } from '@dockflow/plugin-vector/functions/illustrator/evaluate';
import { exportGraphicStyleLibrary } from '@dockflow/plugin-vector/functions/illustrator/export-graphic-style-library';
import { filterGraphicStyles } from '@dockflow/plugin-vector/functions/illustrator/filter-graphic-styles';
import { importGraphicStyleLibrary } from '@dockflow/plugin-vector/functions/illustrator/import-graphic-style-library';
import {
  type Appearance,
  createDocument,
  fillItem,
  normalizeDocument,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveAppearanceItem } from '@dockflow/plugin-vector/functions/illustrator/move-appearance-item';
import { moveAppearanceRow } from '@dockflow/plugin-vector/functions/illustrator/move-appearance-row';
import { openGraphicStyleLibrary } from '@dockflow/plugin-vector/functions/illustrator/open-graphic-style-library';
import { redefineGraphicStyle } from '@dockflow/plugin-vector/functions/illustrator/redefine-graphic-style';
import { removeAppearanceItem } from '@dockflow/plugin-vector/functions/illustrator/remove-appearance-item';
import { removeAppearanceRow } from '@dockflow/plugin-vector/functions/illustrator/remove-appearance-row';
import { reorderAppearanceRow } from '@dockflow/plugin-vector/functions/illustrator/reorder-appearance-row';
import { setAppearanceTarget } from '@dockflow/plugin-vector/functions/illustrator/set-appearance-target';
import { setDefaultAppearance } from '@dockflow/plugin-vector/functions/illustrator/set-default-appearance';
import { setGraphicStyleOptions } from '@dockflow/plugin-vector/functions/illustrator/set-graphic-style-options';

const rect = (id: string, x = 0): VectorNode => ({
  kind: 'path',
  id,
  name: id,
  subpaths: [
    {
      closed: true,
      anchors: [
        { point: { x, y: 0 } },
        { point: { x: x + 40, y: 0 } },
        { point: { x: x + 40, y: 40 } },
        { point: { x, y: 40 } },
      ],
    },
  ],
  appearance: { items: [fillItem(solidPaint('#ff0000'))], opacity: 1 },
  visible: true,
  locked: false,
  layerId: 'layer-1',
});

const stacked = (): Appearance => ({
  opacity: 0.8,
  items: [strokeItem(solidPaint('#000000'), 3), fillItem(solidPaint('#00ff00'))],
  effects: [
    {
      id: 'fx-warp',
      kind: 'warp',
      visible: true,
      style: 'arc',
      bend: 20,
      horizontal: 0,
      vertical: 0,
    },
    {
      id: 'fx-shadow',
      kind: 'drop-shadow',
      visible: false,
      opacity: 0.5,
      offsetX: 2,
      offsetY: 2,
      blur: 2,
      color: '#000000',
      blendMode: 'multiply',
    },
  ],
});

describe('appearance rows (§7)', () => {
  test('unified stacking order with opacity pinned at the bottom', () => {
    const rows = appearanceRows(stacked());
    expect(rows.map((row) => row.type)).toEqual(['item', 'item', 'effect', 'effect', 'opacity']);
    expect(rows[0]!.label).toContain('Stroke 3pt');
    expect(rows[2]!.label).toContain('Warp');
    expect(rows[4]!.label).toBe('Opacity 80%');
  });

  test('drag reorder interleaves effects and syncs array order', () => {
    const appearance = stacked();
    const fillId = appearance.items[1]!.id;
    const next = reorderAppearanceRow(appearance, 'fx-shadow', 0);
    expect(appearanceRows(next).map((row) => row.id)).toEqual([
      'fx-shadow',
      appearance.items[0]!.id,
      fillId,
      'fx-warp',
      'opacity',
    ]);
    // Effects array relative order follows the stack (evaluation order).
    expect(next.effects?.map((effect) => effect.id)).toEqual(['fx-shadow', 'fx-warp']);
    const moved = moveAppearanceRow(next, fillId, -1);
    expect(moved.items.map((item) => item.id)).toEqual([fillId, appearance.items[0]!.id]);
  });

  test('junk stackOrder is repaired, missing rows appended', () => {
    const appearance = { ...stacked(), stackOrder: ['fx-warp', 'nope', 'fx-warp'] };
    const rows = appearanceRows(appearance);
    expect(rows[0]!.id).toBe('fx-warp');
    expect(rows).toHaveLength(5);
    expect(new Set(rows.map((row) => row.id)).size).toBe(5);
  });

  test('duplicate and remove work for item and effect rows', () => {
    const appearance = stacked();
    const dup = duplicateAppearanceRow(appearance, 'fx-warp');
    expect(dup.effects).toHaveLength(3);
    expect(appearanceRows(dup)[2]!.label).toContain('Warp');
    const removed = removeAppearanceRow(dup, appearance.items[0]!.id);
    expect(removed.items).toHaveLength(1);
    expect(removeAppearanceRow(appearance, 'opacity')).toEqual(
      expect.objectContaining({ items: appearance.items }),
    );
  });

  test('copy row / whole appearance to another object', () => {
    const doc = createDocument('t');
    const a = { ...rect('a'), appearance: stacked() };
    doc.nodes = [a, rect('b', 60)];
    const copied = copyAppearanceRowToNode(doc, 'a', 'fx-warp', 'b');
    const b = copied.nodes[1]!;
    expect(b.appearance.effects![0]!.kind).toBe('warp');
    expect(b.appearance.effects![0]!.id).not.toBe('fx-warp');
    const whole = copyAppearanceToNode(doc, 'a', 'b');
    expect(whole.nodes[1]!.appearance.items).toHaveLength(2);
    expect(whole.nodes[1]!.appearance.opacity).toBe(0.8);
  });
});

describe('appearance targets (§7)', () => {
  const docWithGroup = (): VectorDocument => {
    const doc = createDocument('t');
    doc.nodes = [
      {
        kind: 'group',
        id: 'g1',
        name: 'Group 1',
        children: [rect('a'), rect('b', 60)],
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
        layerId: 'layer-1',
      },
    ];
    return doc;
  };

  test('object/group/layer targets resolve and write back', () => {
    const doc = docWithGroup();
    expect(appearanceTarget(doc, 'a', 'object')?.label).toContain('a (path)');
    expect(appearanceTarget(doc, 'a', 'group')?.id).toBe('g1');
    expect(appearanceTarget(doc, 'a', 'layer')?.kind).toBe('layer');
    const fill: Appearance = { items: [fillItem(solidPaint('#0000ff'))], opacity: 0.5 };
    const next = setAppearanceTarget(doc, { kind: 'group', id: 'g1' }, fill);
    const group = next.nodes[0]!;
    expect(group.appearance.items).toHaveLength(1);
    const layered = setAppearanceTarget(doc, { kind: 'layer', id: 'layer-1' }, fill);
    expect(layered.layers[0]!.appearance?.opacity).toBe(0.5);
  });

  test('group appearance paints over contained artwork in evaluation', () => {
    const doc = docWithGroup();
    const next = setAppearanceTarget(
      doc,
      { kind: 'group', id: 'g1' },
      {
        items: [fillItem(solidPaint('#0000ff'))],
        opacity: 0.5,
      },
    );
    const evaluated = evaluateDocument(next);
    const overlay = evaluated.find((entry) => entry.node.id === 'g1-group-appearance');
    expect(overlay).toBeDefined();
    expect(overlay?.node.appearance.opacity).toBe(0.5);
    // Overlay paints after (above) the contained children.
    expect(evaluated.indexOf(overlay as never)).toBe(evaluated.length - 1);
    expect(overlay?.node.kind === 'path' && overlay.node.subpaths).toHaveLength(2);
  });

  test('layer appearance paints over that layer only, in node order', () => {
    const doc = createDocument('t');
    doc.layers.push({ ...doc.layers[0]!, id: 'layer-2', name: 'Layer 2' });
    doc.nodes = [rect('a'), { ...rect('b', 60), layerId: 'layer-2' }];
    const next = setAppearanceTarget(
      doc,
      { kind: 'layer', id: 'layer-1' },
      {
        items: [strokeItem(solidPaint('#0000ff'), 2)],
        opacity: 1,
      },
    );
    const ids = evaluateDocument(next).map((entry) => entry.node.id);
    expect(ids).toEqual(['a', 'layer-1-layer-appearance', 'b']);
  });
});

describe('graphic styles (§7)', () => {
  test('create, apply with link, redefine propagates, break link', () => {
    const doc = createDocument('t');
    doc.nodes = [{ ...rect('a'), appearance: stacked() }, rect('b', 60), rect('c', 120)];
    let next = createGraphicStyle(doc, 'a', 'Mine');
    const styleId = next.graphicStyles[0]!.id;
    expect(next.nodes[0]!.appearance.graphicStyleId).toBe(styleId);
    next = applyGraphicStyleToNodes(next, styleId, ['b']);
    expect(next.nodes[1]!.appearance.items).toHaveLength(2);
    expect(next.nodes[1]!.appearance.graphicStyleId).toBe(styleId);
    // Edit a, redefine: b follows, c untouched.
    next = {
      ...next,
      nodes: next.nodes.map((node) =>
        node.id === 'a'
          ? { ...node, appearance: { items: [fillItem(solidPaint('#123456'))], opacity: 1 } }
          : node,
      ),
    };
    next = redefineGraphicStyle(next, styleId, 'a');
    expect(next.nodes[1]!.appearance.items).toHaveLength(1);
    expect(next.nodes[2]!.appearance.items[0]!.paint).toEqual(solidPaint('#ff0000'));
    next = breakGraphicStyleLink(next, 'b');
    expect(next.nodes[1]!.appearance.graphicStyleId).toBeUndefined();
    expect(next.nodes[1]!.appearance.items).toHaveLength(1);
  });

  test('options apply scope, duplicate, delete clears links, search', () => {
    const doc = createDocument('t');
    doc.nodes = [rect('a'), rect('b', 60)];
    let next = createGraphicStyle(doc, 'a', 'Additive');
    const styleId = next.graphicStyles[0]!.id;
    next = setGraphicStyleOptions(next, styleId, { name: 'Renamed', applyScope: 'add' });
    expect(next.graphicStyles[0]!.name).toBe('Renamed');
    next = applyGraphicStyleToNodes(next, styleId, ['b']); // scope add: keeps own fill
    expect(next.nodes[1]!.appearance.items).toHaveLength(2);
    expect(next.nodes[1]!.appearance.graphicStyleId).toBeUndefined();
    next = applyGraphicStyleToNodes(next, 'style-outline', ['b'], 'replace');
    expect(next.nodes[1]!.appearance.graphicStyleId).toBe('style-outline');
    expect(filterGraphicStyles(next.graphicStyles, 'ren')).toHaveLength(1);
    expect(filterGraphicStyles(next.graphicStyles, 'zzz')).toHaveLength(0);
    next = deleteGraphicStyle(next, styleId);
    expect(next.graphicStyles).toHaveLength(0);
    expect(next.nodes[0]!.appearance.graphicStyleId).toBeUndefined();
    expect(next.nodes[0]!.appearance.items.length).toBeGreaterThan(0);
  });

  test('libraries: built-in sets open, export/import round-trips, junk refused', () => {
    const doc = createDocument('t');
    expect(GRAPHIC_STYLE_LIBRARIES.map((library) => library.name)).toContain('Buttons');
    let next = openGraphicStyleLibrary(doc, 'Buttons');
    expect(next.graphicStyles).toHaveLength(3);
    next = openGraphicStyleLibrary(next, 'Buttons'); // deduped by name
    expect(next.graphicStyles).toHaveLength(3);
    const json = exportGraphicStyleLibrary(next);
    const imported = importGraphicStyleLibrary(createDocument('u'), json);
    expect(imported.graphicStyles).toHaveLength(3);
    expect(imported.graphicStyles[0]!.id).not.toBe(next.graphicStyles[0]!.id);
    expect(() => importGraphicStyleLibrary(doc, 'not json')).toThrow('not valid JSON');
    expect(() => importGraphicStyleLibrary(doc, '{"format":"x","styles":[]}')).toThrow(
      'dockflow-graphic-styles',
    );
  });
});

describe('default appearance (§7)', () => {
  test('set/reset and document round-trip through normalisation', () => {
    const doc = createDocument('t');
    expect(documentDefaultAppearance(doc).items).toHaveLength(2);
    const custom: Appearance = { items: [fillItem(solidPaint('#00aa00'))], opacity: 0.9 };
    const next = setDefaultAppearance(doc, custom);
    expect(documentDefaultAppearance(next).opacity).toBe(0.9);
    const roundTripped = normalizeDocument(JSON.parse(JSON.stringify(next)));
    expect(roundTripped.defaultAppearance?.items).toHaveLength(1);
    expect(setDefaultAppearance(next, null).defaultAppearance).toBeUndefined();
  });

  test('stack order and style link survive normalisation', () => {
    const doc = createDocument('t');
    doc.nodes = [{ ...rect('a'), appearance: { ...stacked(), stackOrder: ['fx-warp'] } }];
    const roundTripped = normalizeDocument(JSON.parse(JSON.stringify(doc)));
    expect(roundTripped.nodes[0]!.appearance.stackOrder).toEqual(['fx-warp']);
    expect(appearanceRows(roundTripped.nodes[0]!.appearance)[0]!.id).toBe('fx-warp');
  });
});

describe('appearance item stack operations', () => {
  test('duplicate inserts a fresh-id copy above the original', () => {
    const base = addAppearanceItem(clearAppearance(), 'fill');
    const id = base.items[0]!.id;
    const dup = duplicateAppearanceItem(base, id);
    expect(dup.items).toHaveLength(2);
    expect(dup.items[1]!.id).toBe(id);
    expect(dup.items[0]!.id).not.toBe(id);
    expect(duplicateAppearanceItem(base, 'missing')).toBe(base);
  });
  test('remove and move respect stack bounds', () => {
    let base = addAppearanceItem(clearAppearance(), 'fill');
    base = addAppearanceItem(base, 'stroke');
    const [top, bottom] = [base.items[0]!.id, base.items[1]!.id];
    expect(moveAppearanceItem(base, top, -1)).toBe(base);
    expect(moveAppearanceItem(base, bottom, 1)).toBe(base);
    expect(moveAppearanceItem(base, top, 1).items.map((i) => i.id)).toEqual([bottom, top]);
    expect(removeAppearanceItem(base, top).items.map((i) => i.id)).toEqual([bottom]);
  });
});
