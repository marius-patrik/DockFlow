import { cn } from 'cn';
import { useCallback, useRef } from 'react';
import { computedThemeVar } from '@/lib/computed-theme-var';
import { beginPointerDrag } from '@/lib/drag/begin-pointer-drag';
import { resolvePanelSidebarWidths } from '@/lib/panel-sidebar/resolve-panel-sidebar-widths';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';
import { clampPanelSidebarWidth } from './clamp-panel-sidebar-width';
import { PANEL_SIDEBAR_WIDTHS_KEY, type PanelSidebarProps, type Widths } from './PanelSidebar';

function storedWidth(widths: unknown, id: string): number | null {
  if (!widths || typeof widths !== 'object') return null;
  const value = (widths as Widths)[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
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
  const width = clampPanelSidebarWidth(persisted ?? defaultWidth, minWidth, maxWidth);
  const asideRef = useRef<HTMLElement | null>(null);

  const persist = useCallback(
    (next: number) => {
      updateSettingsValues({
        [PANEL_SIDEBAR_WIDTHS_KEY]: { ...(widths ?? {}), [id]: next },
      });
    },
    [id, widths],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = width;
    const widthAt = (clientX: number) =>
      clampPanelSidebarWidth(
        startWidth + (side === 'left' ? clientX - startX : startX - clientX),
        minWidth,
        maxWidth,
      );
    // Per frame: DOM width only — no React re-render of the sidebar
    // subtree; persist once on release.
    beginPointerDrag(event.currentTarget, event.pointerId, {
      onMove: (clientX) => {
        if (asideRef.current) asideRef.current.style.width = `${widthAt(clientX)}px`;
      },
      onEnd: (clientX) => {
        persist(widthAt(clientX));
        if (asideRef.current) asideRef.current.style.width = '';
      },
      onCancel: () => {
        if (asideRef.current) asideRef.current.style.width = '';
      },
    });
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
      ref={asideRef}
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
        onKeyDown={onKeyDown}
        onDoubleClick={() => persist(defaultWidth)}
      />
    </aside>
  );
}
