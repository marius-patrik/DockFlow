/**
 * Live geometry probe overlay (STYLING-ENGINE §X): measures the
 * rendered shell against the spacing contract and draws every junction
 * with its measured px, coloured by status. Lazy-loaded with the shell
 * edit panel; rendered only while the probe toggle is on in edit mode.
 * Contract: .agents/requirements/styling-geometry-probe.md.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatProbeValue } from '@/lib/geometry-probe/format-probe-value';
import { measureGeometry } from '@/lib/geometry-probe/measure-geometry';
import type {
  ProbeInput,
  ProbeMeasurement,
  ProbeRect,
  ProbeRegion,
  ProbeStatus,
} from '@/lib/geometry-probe/probe-types';
import { resolveTokenPx } from '@/lib/geometry-probe/resolve-token-px';
import { SHELL_ELEMENT_MAP } from '@/lib/shell-layout';

const STATUS_COLOUR: Record<ProbeStatus, string> = {
  pass: 'var(--success)',
  info: 'var(--muted-foreground)',
  warn: 'var(--warning)',
  fail: 'var(--destructive)',
};

function toRect(id: string, label: string, el: Element): ProbeRect {
  const r = el.getBoundingClientRect();
  return { id, label, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

/** Collect the live shell geometry; same rects under every profile. */
function collectProbeInput(dockOffset: number): ProbeInput {
  // Derived tokens (--main-gap, --shell-spacing) compute to token
  // streams, not px; resolve through layout (0 is a real value).
  const token = resolveTokenPx;
  const spacing = token('--shell-spacing', 4);
  const mainGap = token('--main-gap', spacing);
  const minTargetSize = token('--min-target-size', 24);
  const regions: ProbeRegion[] = [];
  // Every rendered bar instance (builtin, activity, user-added).
  const containers = document.querySelectorAll('[data-shell-region-container]');
  for (const container of containers) {
    const def = {
      id: container.getAttribute('data-shell-region-container') ?? '',
      label: container.getAttribute('aria-label')?.replace(/ region$/, '') ?? '',
    };
    if (!def.id) continue;
    const elements = [
      ...document.querySelectorAll(`[data-shell-element][data-shell-region="${def.id}"]`),
    ].map((el) => {
      const elementId = el.getAttribute('data-shell-element') ?? 'element';
      return toRect(
        el.getAttribute('data-shell-instance') ?? elementId,
        SHELL_ELEMENT_MAP.get(elementId)?.label ?? elementId,
        el,
      );
    });
    regions.push({
      id: def.id,
      label: def.label,
      axis: container.classList.contains('flex-col') ? 'y' : 'x',
      // Region padding lives on the chrome wrapper (header/footer/
      // sidebar column), not the inner region container; measuring the
      // container reports every inset as 0.
      rect: toRect(
        def.id,
        def.label,
        document.querySelector(`[data-shell-region-chrome="${def.id}"]`) ?? container,
      ),
      elements,
    });
  }
  const shellRoot = document.querySelector('[data-window-backdrop]');
  const mainCard = document.querySelector('.dockflow-main-card');
  const pinnedEl = document.querySelector('[data-pinned-surface]');
  const pinnedKind = pinnedEl?.getAttribute('data-pinned-surface') ?? '';
  const pinned = pinnedEl
    ? {
        kind: pinnedKind,
        rect: toRect('pinned', 'Pinned surface', pinnedEl),
        // Pinned-app buttons only: start/account/settings/omnibar
        // controls share the surface but not the rail pitch.
        buttons: [...pinnedEl.querySelectorAll('[data-ctx-panel-id]')].map((button, index) =>
          toRect(
            `pinned-${index}`,
            button.getAttribute('aria-label') ?? `Pinned ${index + 1}`,
            button,
          ),
        ),
        gap: token(pinnedKind === 'dock-floating' ? '--dock-gap' : '--activitybar-gap', spacing),
      }
    : undefined;
  return {
    spacing,
    mainGap,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    regions,
    shellRoot: shellRoot ? toRect('shell', 'Shell', shellRoot) : undefined,
    mainCard: mainCard ? toRect('main', 'Main card', mainCard) : undefined,
    pinned,
    dockOffset,
    minTargetSize,
  };
}

export interface GeometryProbeReading {
  spacing: number;
  mainGap: number;
  minTargetSize: number;
  measurements: ProbeMeasurement[];
}

export function GeometryProbeOverlay({
  dockOffset,
  onReading,
}: {
  dockOffset: number;
  onReading: (reading: GeometryProbeReading) => void;
}) {
  const [reading, setReading] = useState<GeometryProbeReading | null>(null);
  const onReadingRef = useRef(onReading);
  onReadingRef.current = onReading;

  useEffect(() => {
    let lastKey = '';
    const measure = () => {
      const input = collectProbeInput(dockOffset);
      const next: GeometryProbeReading = {
        spacing: input.spacing,
        mainGap: input.mainGap,
        minTargetSize: input.minTargetSize ?? 24,
        measurements: measureGeometry(input),
      };
      // Dragging in edit mode re-measures on the tick; only re-render
      // (and notify the panel) when something actually moved.
      const key = JSON.stringify(next);
      if (key === lastKey) return;
      lastKey = key;
      setReading(next);
      onReadingRef.current(next);
    };
    measure();
    const timer = window.setInterval(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
  }, [dockOffset]);

  if (!reading) return null;
  return createPortal(
    <div
      aria-hidden="true"
      data-geometry-probe=""
      className="pointer-events-none fixed inset-0 z-[90]"
    >
      <svg aria-hidden="true" className="absolute inset-0 size-full">
        {reading.measurements.map((m) => (
          <line
            key={m.id}
            x1={m.segment.x1}
            y1={m.segment.y1}
            x2={m.segment.x2}
            y2={m.segment.y2}
            stroke={STATUS_COLOUR[m.status]}
            strokeWidth={m.status === 'info' ? 1 : 2}
            strokeDasharray={m.status === 'info' ? '2 3' : undefined}
            opacity={m.status === 'info' ? 0.45 : 0.9}
          />
        ))}
      </svg>
      {reading.measurements
        .filter((m) => m.status !== 'info')
        .map((m) => (
          <span
            key={m.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded px-0.5 font-mono text-micro leading-compact font-semibold whitespace-nowrap"
            style={{
              left: (m.segment.x1 + m.segment.x2) / 2,
              top: (m.segment.y1 + m.segment.y2) / 2,
              color: STATUS_COLOUR[m.status],
              background: 'var(--popover)',
            }}
          >
            {formatProbeValue(m.value)}
          </span>
        ))}
    </div>,
    document.body,
  );
}
