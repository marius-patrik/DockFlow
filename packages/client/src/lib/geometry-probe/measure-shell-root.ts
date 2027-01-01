import { exactStatus } from './exact-status';
import { mid } from './mid';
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
