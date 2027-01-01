import { TOLERANCE } from './probe-status';
import type { ProbeMeasurement, ProbeRect } from './probe-types';

/**
 * Constraint geometry for panel interiors (#1867): the shell probe
 * measures region gaps/insets/alignment, so verdict defects inside
 * panels — clipped labels, overlapping breadcrumbs, a panel squeezed
 * to a strip, a rail pushed off-centre by a scrollbar gutter, a
 * switch thumb whose end gaps disagree — were invisible to CI and
 * only the maintainer's screen found them. This engine measures
 * those constraints from plain rects, same contract as
 * measureGeometry: no DOM, one measurement per named constraint,
 * `value` is the measured px and `expected` the contract px.
 */
export interface ConstraintInput {
  /** Children must stay inside their container (clipping). */
  containers?: { rect: ProbeRect; children: ProbeRect[] }[];
  /** Siblings in one row/column must not overlap. */
  siblingGroups?: { id: string; label: string; elements: ProbeRect[] }[];
  /** Elements must keep their token minimum size. */
  minSizes?: { rect: ProbeRect; minWidth?: number; minHeight?: number }[];
  /**
   * Element centre must equal container centre. `scrollbarGutter`
   * records a reserved inline-end gutter: content centred in the
   * remaining content box sits gutter/2 off the visual centre, so
   * the measurement names that shift instead of passing it.
   */
  centred?: {
    rect: ProbeRect;
    container: ProbeRect;
    axis?: 'x' | 'y';
    scrollbarGutter?: number;
  }[];
  /** Control thumb end gaps must agree (switch travel symmetry). */
  controls?: {
    id: string;
    label: string;
    track: ProbeRect;
    thumbStart: ProbeRect;
    thumbEnd: ProbeRect;
  }[];
  /** Separator spacing above and below the line must agree. */
  separators?: { id: string; label: string; gapBefore: number; gapAfter: number }[];
}

const width = (r: ProbeRect) => r.right - r.left;
const height = (r: ProbeRect) => r.bottom - r.top;
const centreX = (r: ProbeRect) => (r.left + r.right) / 2;
const centreY = (r: ProbeRect) => (r.top + r.bottom) / 2;
const segmentOf = (r: ProbeRect) => ({ x1: r.left, y1: r.top, x2: r.right, y2: r.bottom });

function measureClipping(input: ConstraintInput, out: ProbeMeasurement[]): void {
  for (const { rect: container, children } of input.containers ?? []) {
    for (const child of children) {
      const overflow = Math.max(
        container.left - child.left,
        child.right - container.right,
        container.top - child.top,
        child.bottom - container.bottom,
        0,
      );
      out.push({
        id: `clip:${container.id}:${child.id}`,
        kind: 'clipping',
        label: `${child.label} inside ${container.label}`,
        value: overflow,
        expected: 0,
        status: overflow <= TOLERANCE ? 'pass' : 'fail',
        segment: segmentOf(child),
      });
    }
  }
}

function measureOverlap(input: ConstraintInput, out: ProbeMeasurement[]): void {
  for (const group of input.siblingGroups ?? []) {
    const elements = group.elements.filter((el) => width(el) > 0 && height(el) > 0);
    for (let i = 0; i < elements.length; i++) {
      for (let j = i + 1; j < elements.length; j++) {
        const a = elements[i]!;
        const b = elements[j]!;
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        const overlap = overlapX > 0 && overlapY > 0 ? Math.min(overlapX, overlapY) : 0;
        out.push({
          id: `overlap:${group.id}:${a.id}:${b.id}`,
          kind: 'overlap',
          label: `${a.label} / ${b.label} in ${group.label}`,
          value: overlap,
          expected: 0,
          status: overlap <= TOLERANCE ? 'pass' : 'fail',
          segment: segmentOf(b),
        });
      }
    }
  }
}

function measureMinSizes(input: ConstraintInput, out: ProbeMeasurement[]): void {
  for (const { rect, minWidth, minHeight } of input.minSizes ?? []) {
    if (minWidth !== undefined) {
      out.push({
        id: `min-width:${rect.id}`,
        kind: 'min-size',
        label: `${rect.label} min width`,
        value: width(rect),
        expected: minWidth,
        status: width(rect) >= minWidth - TOLERANCE ? 'pass' : 'fail',
        segment: segmentOf(rect),
      });
    }
    if (minHeight !== undefined) {
      out.push({
        id: `min-height:${rect.id}`,
        kind: 'min-size',
        label: `${rect.label} min height`,
        value: height(rect),
        expected: minHeight,
        status: height(rect) >= minHeight - TOLERANCE ? 'pass' : 'fail',
        segment: segmentOf(rect),
      });
    }
  }
}

function measureCentred(input: ConstraintInput, out: ProbeMeasurement[]): void {
  for (const { rect, container, axis = 'x', scrollbarGutter = 0 } of input.centred ?? []) {
    const offset =
      axis === 'x' ? centreX(rect) - centreX(container) : centreY(rect) - centreY(container);
    out.push({
      id: `centre:${container.id}:${rect.id}`,
      kind: 'centre-offset',
      label:
        scrollbarGutter > 0
          ? `${rect.label} centred in ${container.label} (scrollbar gutter ${scrollbarGutter}px)`
          : `${rect.label} centred in ${container.label}`,
      value: offset,
      expected: 0,
      status: Math.abs(offset) <= TOLERANCE ? 'pass' : 'fail',
      segment: segmentOf(rect),
    });
  }
}

function measureControls(input: ConstraintInput, out: ProbeMeasurement[]): void {
  for (const { id, label, track, thumbStart, thumbEnd } of input.controls ?? []) {
    const startGap = thumbStart.left - track.left;
    const endGap = track.right - thumbEnd.right;
    const crossGap = thumbStart.top - track.top;
    const asymmetry = Math.max(
      Math.abs(startGap - endGap),
      Math.abs(startGap - crossGap),
      Math.abs(endGap - crossGap),
    );
    out.push({
      id: `control-symmetry:${id}`,
      kind: 'control-symmetry',
      label: `${label} thumb gaps (start ${startGap}px, end ${endGap}px, cross ${crossGap}px)`,
      value: asymmetry,
      expected: 0,
      status: asymmetry <= TOLERANCE ? 'pass' : 'fail',
      segment: segmentOf(track),
    });
  }
}

function measureSeparators(input: ConstraintInput, out: ProbeMeasurement[]): void {
  for (const { id, label, gapBefore, gapAfter } of input.separators ?? []) {
    const asymmetry = Math.abs(gapBefore - gapAfter);
    out.push({
      id: `separator-symmetry:${id}`,
      kind: 'control-symmetry',
      label: `${label} separator gaps (before ${gapBefore}px, after ${gapAfter}px)`,
      value: asymmetry,
      expected: 0,
      status: asymmetry <= TOLERANCE ? 'pass' : 'fail',
      segment: { x1: 0, y1: 0, x2: 0, y2: gapBefore + gapAfter },
    });
  }
}

export function measureConstraints(input: ConstraintInput): ProbeMeasurement[] {
  const out: ProbeMeasurement[] = [];
  measureClipping(input, out);
  measureOverlap(input, out);
  measureMinSizes(input, out);
  measureCentred(input, out);
  measureControls(input, out);
  measureSeparators(input, out);
  return out;
}
