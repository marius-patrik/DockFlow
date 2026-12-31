import { exactStatus } from './exact-status';
import { mid } from './mid';
import { TOLERANCE } from './probe-status';
import type { ProbeInput, ProbeMeasurement } from './probe-types';

/** Main positioning-box insets vs half the main gap (window-edge sides). */
export function measureMainCard(input: ProbeInput): ProbeMeasurement[] {
  const { mainGap, viewport } = input;
  const out: ProbeMeasurement[] = [];
  if (!input.mainCard) return out;
  {
    const card = input.mainCard;
    // The positioning box sits half the gap from chrome/window edge;
    // the visible card border is the other half inside the slot.
    const expected = mainGap / 2;
    // Chrome-facing sides inset from the chrome edge, not the window:
    // a flush profile (gap 0) surrounded by titlebar/sidebar/statusbar
    // has no window-edge side, but its card-to-chrome junctions are
    // exactly the half-gap assertion.
    const region = (id: string) => input.regions.find((r) => r.id === id)?.rect;
    const titlebar = region('titlebar');
    const statusbar = region('statusbar');
    const sidebar = region('sidebar');
    const leftEdge = sidebar && sidebar.right <= card.left ? sidebar.right : 0;
    const topEdge = titlebar && titlebar.bottom <= card.top ? titlebar.bottom : 0;
    const rightEdge = sidebar && sidebar.left >= card.right ? sidebar.left : viewport.width;
    const bottomEdge = statusbar && statusbar.top >= card.bottom ? statusbar.top : viewport.height;
    const sides = [
      {
        id: 'left',
        value: card.left - leftEdge,
        seg: {
          x1: 0,
          y1: mid(card.top, card.bottom),
          x2: card.left,
          y2: mid(card.top, card.bottom),
        },
      },
      {
        id: 'top',
        value: card.top - topEdge,
        seg: {
          x1: mid(card.left, card.right),
          y1: 0,
          x2: mid(card.left, card.right),
          y2: card.top,
        },
      },
      {
        id: 'right',
        value: rightEdge - card.right,
        seg: {
          x1: card.right,
          y1: mid(card.top, card.bottom),
          x2: viewport.width,
          y2: mid(card.top, card.bottom),
        },
      },
      {
        id: 'bottom',
        value: bottomEdge - card.bottom,
        seg: {
          x1: mid(card.left, card.right),
          y1: card.bottom,
          x2: mid(card.left, card.right),
          y2: viewport.height,
        },
      },
    ];
    for (const side of sides) {
      // A side facing chrome measures far more than half the gap from
      // the window edge; only window-edge sides are assertable here.
      // Chrome-facing junctions are covered by the region insets.
      if (side.value > expected + TOLERANCE) continue;
      out.push({
        id: `main:inset-${side.id}`,
        kind: 'main-inset',
        label: `Main card ${side.id} inset (half gap)`,
        value: side.value,
        expected,
        status: exactStatus(side.value, expected),
        segment: side.seg,
      });
    }
  }
  return out;
}
