import { detectShellKind } from '@dockflow/lib/detect-shell-kind';
import { useEffect } from 'react';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { snapWindowRect } from '@/lib/snap-window-rect';
import type { WindowResizeDirection } from '@/lib/window-resize-direction';

/**
 * Native (Tauri) window edge resize zone + snap distance, both
 * adjustable theme vars (`--window-resize-zone`,
 * `--window-snap-distance`). Eight invisible handles sized by the
 * zone var start the OS resize drag; window moves snap to monitor
 * edges within the snap distance. Web shell renders nothing —
 * the browser owns its window. Form follows function.
 */

const HANDLES: { direction: WindowResizeDirection; style: React.CSSProperties }[] = [
  {
    direction: 'North',
    style: {
      top: 0,
      left: 'var(--window-resize-zone)',
      right: 'var(--window-resize-zone)',
      height: 'var(--window-resize-zone)',
      cursor: 'ns-resize',
    },
  },
  {
    direction: 'South',
    style: {
      bottom: 0,
      left: 'var(--window-resize-zone)',
      right: 'var(--window-resize-zone)',
      height: 'var(--window-resize-zone)',
      cursor: 'ns-resize',
    },
  },
  {
    direction: 'West',
    style: {
      left: 0,
      top: 'var(--window-resize-zone)',
      bottom: 'var(--window-resize-zone)',
      width: 'var(--window-resize-zone)',
      cursor: 'ew-resize',
    },
  },
  {
    direction: 'East',
    style: {
      right: 0,
      top: 'var(--window-resize-zone)',
      bottom: 'var(--window-resize-zone)',
      width: 'var(--window-resize-zone)',
      cursor: 'ew-resize',
    },
  },
  {
    direction: 'NorthWest',
    style: {
      top: 0,
      left: 0,
      width: 'var(--window-resize-zone)',
      height: 'var(--window-resize-zone)',
      cursor: 'nwse-resize',
    },
  },
  {
    direction: 'NorthEast',
    style: {
      top: 0,
      right: 0,
      width: 'var(--window-resize-zone)',
      height: 'var(--window-resize-zone)',
      cursor: 'nesw-resize',
    },
  },
  {
    direction: 'SouthWest',
    style: {
      bottom: 0,
      left: 0,
      width: 'var(--window-resize-zone)',
      height: 'var(--window-resize-zone)',
      cursor: 'nesw-resize',
    },
  },
  {
    direction: 'SouthEast',
    style: {
      bottom: 0,
      right: 0,
      width: 'var(--window-resize-zone)',
      height: 'var(--window-resize-zone)',
      cursor: 'nwse-resize',
    },
  },
];

function themeVarPx(name: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : fallback;
}

export function WindowEdgeResizeHandles() {
  const native = detectShellKind() === 'native';

  useEffect(() => {
    if (!native) return;
    let unlisten: (() => void) | undefined;
    let snapping = false;
    fireAndForget(
      'install window snap listener',
      (async () => {
        try {
          const { getCurrentWindow, currentMonitor, PhysicalPosition } = await import(
            '@tauri-apps/api/window'
          );
          const win = getCurrentWindow();
          unlisten = await win.onMoved(async () => {
            if (snapping) return;
            const distance = themeVarPx('--window-snap-distance', 12);
            if (distance <= 0) return;
            const [position, size, monitor] = await Promise.all([
              win.outerPosition(),
              win.outerSize(),
              currentMonitor(),
            ]);
            if (!monitor) return;
            const scale = monitor.scaleFactor || 1;
            const snapped = snapWindowRect(
              {
                x: position.x / scale,
                y: position.y / scale,
                width: size.width / scale,
                height: size.height / scale,
              },
              {
                x: monitor.position.x / scale,
                y: monitor.position.y / scale,
                width: monitor.size.width / scale,
                height: monitor.size.height / scale,
              },
              distance,
            );
            if (snapped.x * scale !== position.x || snapped.y * scale !== position.y) {
              snapping = true;
              try {
                await win.setPosition(
                  new PhysicalPosition(
                    Math.round(snapped.x * scale),
                    Math.round(snapped.y * scale),
                  ),
                );
              } finally {
                snapping = false;
              }
            }
          });
        } catch {
          /* native bridge unavailable: handles still resize */
        }
      })(),
    );
    return () => unlisten?.();
  }, [native]);

  if (!native) return null;
  return (
    <>
      {HANDLES.map((handle) => (
        <div
          key={handle.direction}
          data-window-resize-handle={handle.direction}
          aria-hidden="true"
          style={{ position: 'fixed', zIndex: 2147483000, touchAction: 'none', ...handle.style }}
          onMouseDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            fireAndForget(
              'start native window resize dragging',
              import('@tauri-apps/api/window').then(({ getCurrentWindow }) =>
                getCurrentWindow().startResizeDragging(handle.direction),
              ),
            );
          }}
        />
      ))}
    </>
  );
}
