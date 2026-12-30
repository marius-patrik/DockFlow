import { describe, expect, test } from 'bun:test';
import { distributePanels } from '../../../packages/client/src/lib/distribute-panels';
import { EDITOR_GROUP_LAYOUTS } from '../../../packages/client/src/lib/editor-group-layout';
import { editorGroupLayoutPreset } from '../../../packages/client/src/lib/editor-group-layout-preset';

describe('editor group layout presets', () => {
  test('every preset slot splits from an earlier slot', () => {
    for (const preset of EDITOR_GROUP_LAYOUTS) {
      expect(preset.slots.length).toBeGreaterThan(0);
      preset.slots.forEach((slot, index) => {
        if (index === 0) {
          expect(slot.from).toBeUndefined();
        } else {
          expect(slot.from).toBeLessThan(index);
          expect(['right', 'below'] as string[]).toContain(slot.direction ?? '');
        }
      });
    }
  });

  test('preset lookup by id', () => {
    expect(editorGroupLayoutPreset('grid')?.slots).toHaveLength(4);
    expect(editorGroupLayoutPreset('nope')).toBeUndefined();
  });

  test('distributePanels chunks in order, earlier slots take remainder', () => {
    expect(distributePanels(['a', 'b', 'c', 'd', 'e'], 2)).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e'],
    ]);
    expect(distributePanels(['a', 'b', 'c', 'd'], 4)).toEqual([['a'], ['b'], ['c'], ['d']]);
    expect(distributePanels(['a'], 3)).toEqual([['a'], [], []]);
    expect(distributePanels([], 2)).toEqual([[], []]);
    expect(distributePanels(['a', 'b'], 1)).toEqual([['a', 'b']]);
  });
});
