import { exactStatus, mid, pitchStatus, TOLERANCE } from './probe-status';
import type { ProbeInput, ProbeMeasurement } from './probe-types';

/**
 * Shell root insets vs the viewport: the fixed-height app frame
 * fills the window exactly, so every side expects 0. A side that
 * measures more is dead space on that edge alone — the reserved
 * root scrollbar gutter put --scrollbar-width (10px) on the right
 * with 0 on the left, invisible to the junction measurements
 * because every region inside the frame stayed internally exact
 * (issue #1824). Unlike the main card, no side faces chrome: the
 * frame itself is the outermost box, so all four sides assert.
 */
export function measureShellRoot(input: ProbeInput): ProbeMeasurement[] {
  const { viewport } = input;
  const out: ProbeMeasurement[] = [];
  if (!input.shellRoot) return out;
  const root = input.shellRoot;
  const sides = [
    {
      id: 'left',
      value: root.left,
      seg: { x1: 0, y1: mid(root.top, root.bottom), x2: root.left, y2: mid(root.top, root.bottom) },
    },
    {
      id: 'top',
      value: root.top,
      seg: { x1: mid(root.left, root.right), y1: 0, x2: mid(root.left, root.right), y2: root.top },
    },
    {
      id: 'right',
      value: viewport.width - root.right,
      seg: {
        x1: root.right,
        y1: mid(root.top, root.bottom),
        x2: viewport.width,
        y2: mid(root.top, root.bottom),
      },
    },
    {
      id: 'bottom',
      value: viewport.height - root.bottom,
      seg: {
        x1: mid(root.left, root.right),
        y1: root.bottom,
        x2: mid(root.left, root.right),
        y2: viewport.height,
      },
    },
  ];
  for (const side of sides) {
    out.push({
      id: `shell:inset-${side.id}`,
      kind: 'shell-inset',
      label: `Shell ${side.id} inset (window edge)`,
      value: side.value,
      expected: 0,
      status: exactStatus(side.value, 0),
      segment: side.seg,
    });
  }
  return out;
}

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
    const sides = [
      {
        id: 'left',
        value: card.left,
        seg: {
          x1: 0,
          y1: mid(card.top, card.bottom),
          x2: card.left,
          y2: mid(card.top, card.bottom),
        },
      },
      {
        id: 'top',
        value: card.top,
        seg: {
          x1: mid(card.left, card.right),
          y1: 0,
          x2: mid(card.left, card.right),
          y2: card.top,
        },
      },
      {
        id: 'right',
        value: viewport.width - card.right,
        seg: {
          x1: card.right,
          y1: mid(card.top, card.bottom),
          x2: viewport.width,
          y2: mid(card.top, card.bottom),
        },
      },
      {
        id: 'bottom',
        value: viewport.height - card.bottom,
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

/** Floating-dock edge offset vs its setting + pinned-button pitch. */
export function measurePinned(input: ProbeInput): ProbeMeasurement[] {
  const { spacing, viewport } = input;
  const out: ProbeMeasurement[] = [];
  if (!input.pinned) return out;
  {
    const { rect, buttons, kind } = input.pinned;
    if (kind === 'dock-floating' && input.dockOffset !== undefined) {
      const distances = [
        { id: 'left', value: rect.left },
        { id: 'top', value: rect.top },
        { id: 'right', value: viewport.width - rect.right },
        { id: 'bottom', value: viewport.height - rect.bottom },
      ].sort((a, b) => a.value - b.value);
      const nearest = distances[0]!;
      out.push({
        id: 'dock:offset',
        kind: 'dock-offset',
        label: `Dock offset (${nearest.id} edge)`,
        value: nearest.value,
        expected: input.dockOffset,
        status: exactStatus(nearest.value, input.dockOffset),
        segment:
          nearest.id === 'bottom'
            ? {
                x1: mid(rect.left, rect.right),
                y1: rect.bottom,
                x2: mid(rect.left, rect.right),
                y2: viewport.height,
              }
            : nearest.id === 'top'
              ? {
                  x1: mid(rect.left, rect.right),
                  y1: 0,
                  x2: mid(rect.left, rect.right),
                  y2: rect.top,
                }
              : nearest.id === 'left'
                ? {
                    x1: 0,
                    y1: mid(rect.top, rect.bottom),
                    x2: rect.left,
                    y2: mid(rect.top, rect.bottom),
                  }
                : {
                    x1: rect.right,
                    y1: mid(rect.top, rect.bottom),
                    x2: viewport.width,
                    y2: mid(rect.top, rect.bottom),
                  },
      });
    }
    // Rail pitch = button + surface gap token. Labelled taskbar
    // buttons vary in width, so centre pitch uses the mean size.
    const gap = input.pinned.gap ?? spacing;
    const sorted = [...buttons].sort((a, b) => a.left + a.top - (b.left + b.top));
    for (let i = 0; i + 1 < sorted.length; i++) {
      const a = sorted[i]!;
      const b = sorted[i + 1]!;
      const horizontal = Math.abs(mid(a.top, a.bottom) - mid(b.top, b.bottom)) < 2;
      const size = horizontal
        ? (a.right - a.left + (b.right - b.left)) / 2
        : (a.bottom - a.top + (b.bottom - b.top)) / 2;
      const pitch = horizontal
        ? mid(b.left, b.right) - mid(a.left, a.right)
        : mid(b.top, b.bottom) - mid(a.top, a.bottom);
      if (pitch <= 0) continue;
      out.push({
        id: `pinned:pitch:${a.id}->${b.id}`,
        kind: 'rail-pitch',
        label: `Pinned pitch: ${a.label} → ${b.label}`,
        value: pitch,
        expected: size + gap,
        status: pitchStatus(pitch, size + gap),
        segment: horizontal
          ? {
              x1: mid(a.left, a.right),
              y1: mid(a.top, a.bottom),
              x2: mid(b.left, b.right),
              y2: mid(a.top, a.bottom),
            }
          : {
              x1: mid(a.left, a.right),
              y1: mid(a.top, a.bottom),
              x2: mid(a.left, a.right),
              y2: mid(b.top, b.bottom),
            },
      });
    }
  }
  return out;
}
