import { describe, expect, test } from 'bun:test';
import { partitionToolbarOverflow } from '../../../packages/client/src/lib/partition-toolbar-overflow';

const action = (id: string, priority?: number) => ({ id, priority });
const ids = (items: Array<{ id: string }>) => items.map((item) => item.id);

describe('partitionToolbarOverflow (UX §20 Shell, TODO row 55)', () => {
  test('everything visible when the measured row fits', () => {
    const actions = [action('a'), action('b', 10), action('c')];
    const { visible, overflow } = partitionToolbarOverflow(actions, [30, 30, 30], 200, 0, 2, 30);
    expect(ids(visible)).toEqual(['a', 'b', 'c']);
    expect(overflow).toEqual([]);
  });

  test('highest priority survives narrow width, order preserved', () => {
    const actions = [action('low', 1), action('high', 100), action('mid', 50), action('none')];
    // Budget after gap+overflow button: 122-2-20 = 100px; three 30px
    // buttons + 2 gaps = 94 fits, the fourth (126px row) overflows.
    const { visible, overflow } = partitionToolbarOverflow(
      actions,
      [30, 30, 30, 30],
      122,
      0,
      2,
      20,
    );
    expect(ids(visible)).toEqual(['low', 'high', 'mid']);
    expect(ids(overflow)).toEqual(['none']);
  });

  test('a wide low-priority action yields to a narrow high-priority one', () => {
    const actions = [action('wide', 1), action('narrow', 90), action('also', 80)];
    const { visible, overflow } = partitionToolbarOverflow(actions, [90, 30, 30], 130, 0, 2, 30);
    expect(ids(visible)).toEqual(['narrow', 'also']);
    expect(ids(overflow)).toEqual(['wide']);
  });

  test('reserved chip/help space counts against the row', () => {
    const actions = [action('a', 10), action('b')];
    const { visible, overflow } = partitionToolbarOverflow(actions, [30, 30], 116, 64, 2, 20);
    expect(ids(visible)).toEqual(['a']);
    expect(ids(overflow)).toEqual(['b']);
  });

  test('unmeasured widths keep every action visible', () => {
    const actions = [action('a'), action('b')];
    const { visible, overflow } = partitionToolbarOverflow(actions, [], 40, 0, 2, 30);
    expect(ids(visible)).toEqual(['a', 'b']);
    expect(overflow).toEqual([]);
  });
});
