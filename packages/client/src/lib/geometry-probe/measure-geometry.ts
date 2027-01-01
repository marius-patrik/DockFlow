import { gapStatus } from './gap-status';
import { insetStatus } from './inset-status';
import { measureAlignment } from './measure-alignment';
import { measureMainCard } from './measure-main-card';
import { measurePinned } from './measure-pinned';
import { measureShellRoot } from './measure-shell-root';
import { measureTargets } from './measure-targets';
import { mid } from './mid';
import type { ProbeInput, ProbeMeasurement, ProbeRect } from './probe-types';

/**
 * Measure every spacing junction the shell contract names, from plain
 * rects. Contract: .agents/requirements/styling-geometry-probe.md. The same
 * engine backs the edit-mode overlay today and the headless verify
 * geometry assertions later.
 */
export function measureGeometry(input: ProbeInput): ProbeMeasurement[] {
  const { spacing } = input;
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
    const first = elements[0]!;
    const last = elements[elements.length - 1]!;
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
      const a = elements[i]!;
      const b = elements[i + 1]!;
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

  out.push(
    ...measureShellRoot(input),
    ...measureMainCard(input),
    ...measurePinned(input),
    ...measureTargets(input),
    ...measureAlignment(input),
  );
  return out;
}
