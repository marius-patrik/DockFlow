import { describe, expect, test } from 'bun:test';
import { contrastRatio } from '@dockflow/plugin-vector/functions/illustrator/accessibility-contrast-ratio';
import { accessibilityTree } from '@dockflow/plugin-vector/functions/illustrator/accessibility-tree';
import { altTextAudit } from '@dockflow/plugin-vector/functions/illustrator/alt-text-audit';
import { announce } from '@dockflow/plugin-vector/functions/illustrator/announce';
import { commentPinList } from '@dockflow/plugin-vector/functions/illustrator/comment-pin-list';
import { contrastPresets } from '@dockflow/plugin-vector/functions/illustrator/contrast-presets';
import { editAnchor } from '@dockflow/plugin-vector/functions/illustrator/edit-anchor';
import { jumpToLetter } from '@dockflow/plugin-vector/functions/illustrator/jump-to-letter';
import { keyboardNavStops } from '@dockflow/plugin-vector/functions/illustrator/keyboard-nav-stops';
import type { VectorNode } from '@dockflow/plugin-vector/functions/illustrator/model';
import { navigateStops } from '@dockflow/plugin-vector/functions/illustrator/navigate-stops';
import { nextUnresolvedPin } from '@dockflow/plugin-vector/functions/illustrator/next-unresolved-pin';
import { validateGuideColour } from '@dockflow/plugin-vector/functions/illustrator/validate-guide-colour';

const appearance = {} as never;
const doc = {
  name: 'Poster',
  artboards: [{ id: 'ab1', name: 'Main', x: 0, y: 0, width: 100, height: 100 }],
  layers: [
    {
      id: 'top',
      name: 'Top',
      color: '#f00',
      visible: true,
      locked: false,
      template: false,
      print: true,
      dimImages: 50,
      preview: true,
      outline: false,
    },
    {
      id: 'bottom',
      name: 'Bottom',
      color: '#00f',
      visible: true,
      locked: false,
      template: false,
      print: true,
      dimImages: 50,
      preview: true,
      outline: false,
    },
  ],
  nodes: [
    {
      kind: 'image',
      id: 'img1',
      name: 'Photo',
      appearance,
      visible: true,
      locked: false,
      layerId: 'bottom',
    },
    {
      kind: 'shape',
      id: 'sh1',
      name: 'Čtverec',
      shape: 'rect',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      appearance,
      visible: true,
      locked: false,
      layerId: 'top',
      altText: 'Red square logo',
    },
    {
      kind: 'shape',
      id: 'sh2',
      name: 'Hidden',
      shape: 'rect',
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      appearance,
      visible: false,
      locked: false,
      layerId: 'top',
    },
    {
      kind: 'group',
      id: 'g1',
      name: 'Group',
      appearance,
      visible: true,
      locked: false,
      layerId: 'top',
      altText: 'image of chart.png',
      children: [
        {
          kind: 'text',
          id: 't1',
          name: 'Label',
          text: 'Hello',
          x: 0,
          y: 0,
          fontSize: 12,
          appearance,
          visible: true,
          locked: false,
        },
      ],
    },
  ] as VectorNode[],
};

describe('vector accessibility §24', () => {
  test('tab order is layer-panel order, hidden excluded, groups entered', () => {
    const stops = keyboardNavStops(doc);
    expect(stops.map((s) => s.id)).toEqual(['g1', 't1', 'sh1', 'img1']);
    expect(stops[0]).toMatchObject({ position: 1, total: 4 });
    expect(navigateStops(stops, 'img1', 'next')?.id).toBe('g1');
    expect(navigateStops(stops, 'g1', 'previous')?.id).toBe('img1');
    expect(navigateStops(stops, null, 'last')?.id).toBe('img1');
    expect(jumpToLetter(stops, null, 'r')?.id).toBe('sh1'); // accessible name is alt text
  });

  test('tree mirrors layers with roles and decorative hidden', () => {
    const tree = accessibilityTree(doc);
    expect(tree.role).toBe('document');
    expect(tree.children.map((c) => c.role)).toEqual(['artboard', 'layer', 'layer']);
    const top = tree.children[1];
    expect(top?.children.map((c) => c.id)).toEqual(['g1', 'sh2', 'sh1']);
    expect(top?.children[0]?.children[0]).toMatchObject({ id: 't1', role: 'text', name: 'Hello' });
  });

  test('announcements localise EN/CS/SK and never colour alone', () => {
    expect(
      announce({ type: 'selection', name: 'Logo', kind: 'shape', position: 2, total: 5 }),
    ).toBe('Logo, shape, selected, 2 of 5');
    expect(
      announce({ type: 'selection', name: 'Logo', kind: 'shape', position: 2, total: 5 }, 'cs'),
    ).toContain('vybráno');
    expect(announce({ type: 'message', severity: 'error', message: 'Missing font' }, 'sk')).toBe(
      'Chyba: Missing font',
    );
    expect(
      announce({ type: 'comment', position: 1, total: 2, resolved: false, text: 'Fix' }),
    ).toContain('unresolved');
  });

  test('alt audit flags missing, redundant, filename, artboard', () => {
    const audit = altTextAudit(doc);
    expect(audit.missing).toBe(1);
    expect(audit.withAlt).toBe(2);
    const codes = audit.findings.map((f) => f.code);
    expect(codes).toContain('missing-alt');
    expect(codes).toContain('redundant-alt');
    expect(codes).toContain('filename-alt');
    expect(codes).toContain('artboard-missing-alt');
  });

  test('contrast presets and validation', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('junk', '#ffffff')).toBeNull();
    expect(contrastPresets().length).toBe(5);
    expect(validateGuideColour('#0000ff').ok).toBe(true);
    expect(validateGuideColour('#ffff00').ok).toBe(true); // passes on dark
    expect(validateGuideColour('#808080').message).toContain(':1');
    expect(validateGuideColour('red').ok).toBe(false);
  });

  test('keyboard anchor editing moves handles with point', () => {
    const subpaths = [
      {
        closed: false,
        anchors: [
          { point: { x: 10, y: 10 }, inHandle: { x: 5, y: 10 }, outHandle: { x: 15, y: 10 } },
          { point: { x: 20, y: 20 } },
        ],
      },
    ];
    const nudged = editAnchor(subpaths, 0, 0, { kind: 'nudge', dx: 1, dy: -2 });
    expect(nudged?.subpaths[0]?.anchors[0]).toMatchObject({
      point: { x: 11, y: 8 },
      inHandle: { x: 6, y: 8 },
    });
    expect(nudged?.announcement).toContain('Anchor 1 of 2');
    const handle = editAnchor(subpaths, 0, 0, { kind: 'set', x: 3, y: 4, handle: 'in' });
    expect(handle?.subpaths[0]?.anchors[0]?.inHandle).toEqual({ x: 3, y: 4 });
    expect(editAnchor(subpaths, 0, 9, { kind: 'nudge', dx: 1, dy: 1 })).toBeNull();
  });

  test('comment pins list and next unresolved wraps', () => {
    const pins = [
      { id: 'a', text: 'one', resolved: true, x: 0, y: 0 },
      { id: 'b', text: 'two', resolved: false, x: 1, y: 1 },
    ];
    expect(commentPinList(pins)[1]).toMatchObject({ position: 2, total: 2 });
    expect(nextUnresolvedPin(pins, 'b')?.id).toBe('b');
    expect(
      nextUnresolvedPin(
        pins.map((p) => ({ ...p, resolved: true })),
        null,
      ),
    ).toBeNull();
  });
});
