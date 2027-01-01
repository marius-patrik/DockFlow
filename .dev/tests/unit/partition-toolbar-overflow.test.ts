import { describe, expect, test } from 'bun:test';
import { partitionToolbarOverflow } from '../../../packages/client/src/lib/partition-toolbar-overflow';
import { toolbarRowTotalPx } from '../../../packages/client/src/lib/toolbar-row-total-px';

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

  test('a fractional row total at exact fit keeps every action visible', () => {
    // Labelled buttons measure fractional; the allocated width is the
    // same fractional value, so nothing overflows by an epsilon.
    const actions = [action('a'), action('b'), action('c'), action('d')];
    const widths = [63.4, 58.2, 71.6, 49.2];
    const total = toolbarRowTotalPx(actions.length, widths, 0, 2);
    const { visible, overflow } = partitionToolbarOverflow(actions, widths, total, 0, 2, 30);
    expect(ids(visible)).toEqual(['a', 'b', 'c', 'd']);
    expect(overflow).toEqual([]);
  });

  test('partition and allocation converge instead of jiggling (#1831)', () => {
    // The row basis is the measured total rounded up and never depends
    // on the partition outcome; the titlebar allocates the basis when
    // it fits and shrinks it to the available space when it does not.
    // Feeding each allocation back as `available` must reach a fixed
    // partition in a couple of steps at every width — the old basis
    // (total + overflow button once anything overflowed) oscillated
    // 30px side to side whenever free space absorbed the growth.
    const actions = [action('a'), action('b'), action('c'), action('d')];
    const widths = [63.4, 58.2, 71.6, 49.2];
    const basisPx = Math.ceil(toolbarRowTotalPx(actions.length, widths, 0, 2));
    expect(basisPx).toBe(249);
    for (let spacePx = 80; spacePx <= 400; spacePx += 7.3) {
      let available = Number.POSITIVE_INFINITY;
      let previous = '';
      let stableAt = -1;
      let finalOverflow = -1;
      for (let step = 0; step < 6; step += 1) {
        const { visible, overflow } = partitionToolbarOverflow(
          actions,
          widths,
          available,
          0,
          2,
          30,
        );
        const signature = `${ids(visible).join(',')}|${ids(overflow).join(',')}`;
        finalOverflow = overflow.length;
        if (signature === previous) {
          stableAt = step;
          break;
        }
        previous = signature;
        available = Math.min(basisPx, spacePx);
      }
      expect(stableAt).toBeGreaterThanOrEqual(0);
      expect(stableAt).toBeLessThanOrEqual(2);
      // Free space at or above the fractional total shows everything;
      // a genuinely constrained row keeps a stable overflow whose
      // visible buttons plus the More button fit the allocation.
      if (spacePx >= toolbarRowTotalPx(actions.length, widths, 0, 2)) {
        expect(finalOverflow).toBe(0);
      }
    }
  });
});
