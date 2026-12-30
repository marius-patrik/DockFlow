import { exactStatus } from './exact-status';
import { mid } from './mid';
import { pitchStatus } from './pitch-status';
import type { ProbeInput, ProbeMeasurement } from './probe-types';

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
