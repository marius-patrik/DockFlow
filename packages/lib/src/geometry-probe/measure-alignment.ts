import type { ProbeInput, ProbeMeasurement, ProbeRect } from './probe-types';

/**
 * Shared baselines/edges (UX §6 alignment, salvaged from PR #881): elements in a horizontal
 * bar share a cross-axis centre, elements in a vertical column share
 * a left edge, and pinned buttons share their rail centre. Deviation
 * over 2px is a fail — that is the visible "one icon sits high" bug.
 */
export function measureAlignment(input: ProbeInput): ProbeMeasurement[] {
  const out: ProbeMeasurement[] = [];
  const check = (id: string, label: string, values: number[], rect: ProbeRect) => {
    if (values.length < 2) return;
    const sorted = [...values].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const deviation = Math.max(...values.map((value) => Math.abs(value - median)));
    out.push({
      id,
      kind: 'alignment',
      label,
      value: deviation,
      expected: 0,
      status: deviation <= 2 ? 'pass' : 'fail',
      segment: { x1: rect.left, y1: rect.top, x2: rect.right, y2: rect.bottom },
    });
  };
  for (const region of input.regions) {
    const elements = region.elements.filter((el) => el.right > el.left && el.bottom > el.top);
    if (region.axis === 'x') {
      check(
        `${region.id}:alignment`,
        `${region.label} shared centre line`,
        elements.map((el) => (el.top + el.bottom) / 2),
        region.rect,
      );
    } else {
      check(
        `${region.id}:alignment`,
        `${region.label} shared left edge`,
        elements.map((el) => el.left),
        region.rect,
      );
    }
  }
  if (input.pinned && input.pinned.buttons.length >= 2) {
    const horizontal =
      input.pinned.rect.right - input.pinned.rect.left >=
      input.pinned.rect.bottom - input.pinned.rect.top;
    check(
      'pinned:alignment',
      'Pinned buttons shared centre line',
      input.pinned.buttons.map((button) =>
        horizontal ? (button.top + button.bottom) / 2 : (button.left + button.right) / 2,
      ),
      input.pinned.rect,
    );
  }
  return out;
}
