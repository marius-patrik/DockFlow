import { cn } from 'cn';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { resolvePanelSidebarWidths } from '@/lib/panel-sidebar/resolve-panel-sidebar-widths';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import { computedThemeVar } from '@/lib/theme';

/**
 * Shared resizable panel sidebar (docs/CUSTOMIZATION-AUDIT.md F7): every
 * panel's own sidebar is this component, so width behaviour is one system
 * — drag the edge handle, arrow keys when it is focused, double-click to
 * reset. Widths persist per panel id in settings
 * (`general.panelSidebarWidths`, localStorage + Postgres per account,
 * per-profile snapshot like every other extra), so they survive reloads
 * and follow the account. Handle paint is theme vars
 * (`--panel-sidebar-handle-*`); profiles restyle it with data only.
 * A profile may also pin `--panel-sidebar-default-width` (and the
 * `-min-width`/`-max-width` bounds) so every panel sidebar opens at
 * one consistent width; the stock 0 leaves each panel's own prop
 * default in charge, and a user-dragged persisted width wins over
 * both (STYLING-ENGINE §V).
 */

export const PANEL_SIDEBAR_WIDTHS_KEY = 'general.panelSidebarWidths';

type Widths = Record<string, number>;

function storedWidth(widths: unknown, id: string): number | null {
  if (!widths || typeof widths !== 'object') return null;
  const value = (widths as Widths)[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function clampPanelSidebarWidth(width: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, width)));
}

interface PanelSidebarProps {
  /** Stable persistence id, e.g. `document`, `music`, `blender-properties`. */
  id: string;
  /** Which edge of the panel the sidebar sits on; the handle is opposite. */
  side?: 'left' | 'right';
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  className?: string;
  children: ReactNode;
}

export function PanelSidebar({
  id,
  side = 'left',
  defaultWidth: propDefaultWidth = 256,
  minWidth: propMinWidth = 160,
  maxWidth: propMaxWidth = 560,
  className,
  children,
}: PanelSidebarProps) {
  // Read live per render: a profile switch re-renders via the settings
  // snapshot, so pinned widths apply without a reload.
  const { defaultWidth, minWidth, maxWidth } = resolvePanelSidebarWidths(
    { defaultWidth: propDefaultWidth, minWidth: propMinWidth, maxWidth: propMaxWidth },
    {
      defaultWidth: parseThemeVarNumber(
        computedThemeVar('--panel-sidebar-default-width'),
        0,
        0,
        1600,
      ),
      minWidth: parseThemeVarNumber(computedThemeVar('--panel-sidebar-min-width'), 0, 0, 1600),
      maxWidth: parseThemeVarNumber(computedThemeVar('--panel-sidebar-max-width'), 0, 0, 1600),
    },
  );
  const widths = useSetting<Widths | undefined>(PANEL_SIDEBAR_WIDTHS_KEY);
  const persisted = storedWidth(widths, id);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const width = clampPanelSidebarWidth(dragWidth ?? persisted ?? defaultWidth, minWidth, maxWidth);
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);

  const persist = useCallback(
    (next: number) => {
      updateSettingsValues({
        [PANEL_SIDEBAR_WIDTHS_KEY]: { ...(widths ?? {}), [id]: next },
      });
    },
    [id, widths],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    drag.current = { startX: event.clientX, startWidth: width };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const delta = event.clientX - drag.current.startX;
    setDragWidth(
      clampPanelSidebarWidth(
        drag.current.startWidth + (side === 'left' ? delta : -delta),
        minWidth,
        maxWidth,
      ),
    );
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    if (dragWidth !== null) persist(dragWidth);
    setDragWidth(null);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 16 : 4;
    const direction = side === 'left' ? 1 : -1;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      persist(clampPanelSidebarWidth(width - step * direction, minWidth, maxWidth));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      persist(clampPanelSidebarWidth(width + step * direction, minWidth, maxWidth));
    } else if (event.key === 'Home') {
      event.preventDefault();
      persist(defaultWidth);
    }
  };

  return (
    <aside
      data-panel-sidebar={id}
      className={cn('relative flex shrink-0 flex-col', className)}
      style={{ width }}
    >
      {children}
      <div
        role="slider"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        aria-valuenow={width}
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        tabIndex={0}
        data-panel-sidebar-handle={id}
        className={cn(
          'absolute inset-y-0 z-10 w-(--panel-sidebar-handle-width) cursor-col-resize touch-none outline-none',
          'bg-(--panel-sidebar-handle-background) transition-colors',
          'hover:bg-(--panel-sidebar-handle-hover-background) focus-visible:bg-(--panel-sidebar-handle-hover-background)',
          // Inside the edge: scrollable sidebars clip anything outside.
          side === 'left' ? 'right-0' : 'left-0',
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onDoubleClick={() => persist(defaultWidth)}
      />
    </aside>
  );
}
