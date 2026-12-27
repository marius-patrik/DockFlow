import type { ProbeInput, ProbeMeasurement, ProbeRect, ProbeStatus } from './probe-types';

/** Half a pixel: snapped geometry lands on integers, so this is slack for
 *  device-pixel rounding only, never for a real 1px disagreement. */
const TOLERANCE = 0.5;

function gapStatus(value: number, expected: number): ProbeStatus {
  if (Math.abs(value - expected) <= TOLERANCE) return 'pass';
  // Larger than the token is flex-grow / margin-auto space: legitimate,
  // reported so the author can see it, never a failure.
  if (value > expected) return 'info';
  return 'fail';
}

function exactStatus(value: number, expected: number): ProbeStatus {
  if (Math.abs(value - expected) <= TOLERANCE) return 'pass';
  return Math.abs(value - expected) <= 1.5 ? 'warn' : 'fail';
}

/** Region insets: a little over the token is wrong padding (warn), far
 *  over is flex space before a margin-auto cluster (info). */
function insetStatus(value: number, expected: number): ProbeStatus {
  const diff = value - expected;
  if (Math.abs(diff) <= TOLERANCE) return 'pass';
  if (diff > 1.5) return 'info';
  if (diff > TOLERANCE) return 'warn';
  return 'fail';
}

const mid = (a: number, b: number) => (a + b) / 2;

/**
 * Measure every spacing junction the shell contract names, from plain
 * rects. Contract: docs/plans/styling-geometry-probe.md. The same
 * engine backs the edit-mode overlay today and the headless verify
 * geometry assertions later.
 */
export function measureGeometry(input: ProbeInput): ProbeMeasurement[] {
  const { spacing, mainGap, viewport } = input;
  const out: ProbeMeasurement[] = [];

  for (const region of input.regions) {
    const axis = region.axis;
    const start = (r: ProbeRect) => (axis === 'x' ? r.left : r.top);
    const end = (r: ProbeRect) => (axis === 'x' ? r.right : r.bottom);
    const elements = [...region.elements]
      .filter((el) => end(el) > start(el))
      .sort((a, b) => start(a) - start(b));
    if (elements.length === 0) continue;

    const segment = (from: number, to: number, a: ProbeRect, b?: ProbeRect) =>
      axis === 'x'
        ? {
            x1: from,
            x2: to,
            y1: mid(Math.max(a.top, b?.top ?? a.top), Math.min(a.bottom, b?.bottom ?? a.bottom)),
            y2: mid(Math.max(a.top, b?.top ?? a.top), Math.min(a.bottom, b?.bottom ?? a.bottom)),
          }
        : {
            y1: from,
            y2: to,
            x1: mid(Math.max(a.left, b?.left ?? a.left), Math.min(a.right, b?.right ?? a.right)),
            x2: mid(Math.max(a.left, b?.left ?? a.left), Math.min(a.right, b?.right ?? a.right)),
          };

    // Region insets: the bar/column padding owns exactly 1x spacing.
    const first = elements[0];
    const last = elements[elements.length - 1];
    const startInset = start(first) - start(region.rect);
    out.push({
      id: `${region.id}:inset-start`,
      kind: 'region-inset',
      label: `${region.label} start inset`,
      value: startInset,
      expected: spacing,
      status: insetStatus(startInset, spacing),
      segment: segment(start(region.rect), start(first), first),
    });
    const endInset = end(region.rect) - end(last);
    out.push({
      id: `${region.id}:inset-end`,
      kind: 'region-inset',
      label: `${region.label} end inset`,
      value: endInset,
      expected: spacing,
      status: insetStatus(endInset, spacing),
      segment: segment(end(last), end(region.rect), last),
    });

    for (let i = 0; i + 1 < elements.length; i++) {
      const a = elements[i];
      const b = elements[i + 1];
      const value = start(b) - end(a);
      out.push({
        id: `${region.id}:gap:${a.id}->${b.id}`,
        kind: 'sibling-gap',
        label: `${region.label}: ${a.label} → ${b.label}`,
        value,
        expected: spacing,
        status: gapStatus(value, spacing),
        segment: segment(end(a), start(b), a, b),
      });
    }

    // Fractional origins blur chrome and eat the snapped gap on one
    // side only (the fractional-gap bug class in AGENTS.md).
    for (const el of elements) {
      const remainder = Math.max(
        Math.abs(el.left - Math.round(el.left)),
        Math.abs(el.top - Math.round(el.top)),
      );
      if (remainder > 0.01) {
        out.push({
          id: `${region.id}:fractional:${el.id}`,
          kind: 'fractional',
          label: `${region.label}: ${el.label} fractional origin`,
          value: remainder,
          expected: 0,
          status: 'warn',
          segment: { x1: el.left, y1: el.top, x2: el.left, y2: el.top },
        });
      }
    }
  }

  if (input.mainCard) {
    const card = input.mainCard;
    // The positioning box sits half the gap from chrome/window edge;
    // the visible card border is the other half inside the slot.
    const expected = mainGap / 2;
    const sides = [
      { id: 'left', value: card.left, seg: { x1: 0, y1: mid(card.top, card.bottom), x2: card.left, y2: mid(card.top, card.bottom) } },
      { id: 'top', value: card.top, seg: { x1: mid(card.left, card.right), y1: 0, x2: mid(card.left, card.right), y2: card.top } },
      {
        id: 'right',
        value: viewport.width - card.right,
        seg: { x1: card.right, y1: mid(card.top, card.bottom), x2: viewport.width, y2: mid(card.top, card.bottom) },
      },
      {
        id: 'bottom',
        value: viewport.height - card.bottom,
        seg: { x1: mid(card.left, card.right), y1: card.bottom, x2: mid(card.left, card.right), y2: viewport.height },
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

  if (input.pinned) {
    const { rect, buttons, kind } = input.pinned;
    if (kind === 'dock-floating' && input.dockOffset !== undefined) {
      const distances = [
        { id: 'left', value: rect.left },
        { id: 'top', value: rect.top },
        { id: 'right', value: viewport.width - rect.right },
        { id: 'bottom', value: viewport.height - rect.bottom },
      ].sort((a, b) => a.value - b.value);
      const nearest = distances[0];
      out.push({
        id: 'dock:offset',
        kind: 'dock-offset',
        label: `Dock offset (${nearest.id} edge)`,
        value: nearest.value,
        expected: input.dockOffset,
        status: exactStatus(nearest.value, input.dockOffset),
        segment:
          nearest.id === 'bottom'
            ? { x1: mid(rect.left, rect.right), y1: rect.bottom, x2: mid(rect.left, rect.right), y2: viewport.height }
            : nearest.id === 'top'
              ? { x1: mid(rect.left, rect.right), y1: 0, x2: mid(rect.left, rect.right), y2: rect.top }
              : nearest.id === 'left'
                ? { x1: 0, y1: mid(rect.top, rect.bottom), x2: rect.left, y2: mid(rect.top, rect.bottom) }
                : { x1: rect.right, y1: mid(rect.top, rect.bottom), x2: viewport.width, y2: mid(rect.top, rect.bottom) },
      });
    }
    // Rail pitch = button + 1x spacing, same as bar icon pitch.
    const sorted = [...buttons].sort((a, b) => a.left + a.top - (b.left + b.top));
    for (let i = 0; i + 1 < sorted.length; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      const horizontal = Math.abs(mid(a.top, a.bottom) - mid(b.top, b.bottom)) < 2;
      const size = horizontal ? a.right - a.left : a.bottom - a.top;
      const pitch = horizontal
        ? mid(b.left, b.right) - mid(a.left, a.right)
        : mid(b.top, b.bottom) - mid(a.top, a.bottom);
      if (pitch <= 0) continue;
      out.push({
        id: `pinned:pitch:${a.id}->${b.id}`,
        kind: 'rail-pitch',
        label: `Pinned pitch: ${a.label} → ${b.label}`,
        value: pitch,
        expected: size + spacing,
        status: exactStatus(pitch, size + spacing),
        segment: horizontal
          ? { x1: mid(a.left, a.right), y1: mid(a.top, a.bottom), x2: mid(b.left, b.right), y2: mid(a.top, a.bottom) }
          : { x1: mid(a.left, a.right), y1: mid(a.top, a.bottom), x2: mid(a.left, a.right), y2: mid(b.top, b.bottom) },
      });
    }
  }

  return out;
}
