import { Button } from '@dockflow/lib/components/ui/button';
import {
  resolveSettingsNavWidthRem,
  SETTINGS_NAV_WIDTH_DEFAULT_REM,
  SETTINGS_NAV_WIDTH_MAX_REM,
  SETTINGS_NAV_WIDTH_MIN_REM,
} from '@dockflow/lib/settings-intent-group';
import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';

export interface SettingsNavItem {
  id: string;
  label: string;
  group: string;
  modifiedCount?: number | undefined;
  active: boolean;
  onSelect: () => void;
  prefetch?: (() => void) | undefined;
}

/**
 * Settings section navigation: grouped items with modified-count
 * badges. The column width is the `--settings-nav-width` theme
 * variable (registry default 10rem, adjustable in the Theme editor
 * and by profile-layer data). Dragging its edge or arrow-keying it
 * writes that same variable as a theme override; double-clicking
 * removes the override, back to the registry default.
 */
export function SettingsNav({
  items,
  onWidthChange,
}: {
  items: SettingsNavItem[];
  onWidthChange: (widthRem: number | null) => void;
}) {
  const navItems = items;
  const columnRef = useRef<HTMLDivElement>(null);
  const [dragWidthRem, setDragWidthRem] = useState<number | null>(null);
  const [measuredRem, setMeasuredRem] = useState(SETTINGS_NAV_WIDTH_DEFAULT_REM);
  const dragRef = useRef<{
    startX: number;
    startWidthRem: number;
    rootPx: number;
    rtl: boolean;
  } | null>(null);
  const shownWidthRem = dragWidthRem ?? measuredRem;

  // The rendered column is the truth for the current width, whatever
  // set the variable (registry default, Theme editor, profile layer).
  useEffect(() => {
    const column = columnRef.current;
    if (!column || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const rootPx = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 14;
      setMeasuredRem(resolveSettingsNavWidthRem(column.getBoundingClientRect().width / rootPx));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(column);
    return () => observer.disconnect();
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const rootPx = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 14;
    dragRef.current = {
      startX: event.clientX,
      startWidthRem: shownWidthRem,
      rootPx,
      rtl: event.currentTarget.closest('[dir="rtl"]') !== null,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const deltaRem = ((event.clientX - drag.startX) * (drag.rtl ? -1 : 1)) / drag.rootPx;
    setDragWidthRem(resolveSettingsNavWidthRem(drag.startWidthRem + deltaRem));
  };
  const onPointerUp = () => {
    if (dragRef.current && dragWidthRem !== null) onWidthChange(dragWidthRem);
    dragRef.current = null;
    setDragWidthRem(null);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 1 : 0.25;
    const rtl = event.currentTarget.closest('[dir="rtl"]') !== null;
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = shownWidthRem + (rtl ? -step : step);
    else if (event.key === 'ArrowLeft') next = shownWidthRem + (rtl ? step : -step);
    else if (event.key === 'Home') next = SETTINGS_NAV_WIDTH_MIN_REM;
    else if (event.key === 'End') next = SETTINGS_NAV_WIDTH_MAX_REM;
    if (next === null) return;
    event.preventDefault();
    onWidthChange(resolveSettingsNavWidthRem(next));
  };

  return (
    <div
      ref={columnRef}
      className="relative flex w-(--settings-nav-width) shrink-0"
      style={dragWidthRem === null ? undefined : { width: `${dragWidthRem}rem` }}
    >
      <nav
        aria-label="Settings sections"
        className="flex min-w-0 flex-1 flex-col items-stretch justify-start gap-0.5 overflow-y-auto border-e border-border p-2 text-start"
      >
        {navItems.map((item, index) => (
          <div key={item.id} className="contents">
            {item.group !== navItems[index - 1]?.group ? (
              <p
                className={cn(
                  'w-full px-2 pb-1 text-start text-caption font-medium tracking-wide text-muted-foreground uppercase',
                  index > 0 && 'pt-3',
                )}
              >
                {item.group}
              </p>
            ) : null}
            <Button
              variant="row"
              size="none"
              type="button"
              aria-current={item.active || undefined}
              className={cn(
                'flex w-full items-center justify-start gap-2 rounded-md px-2 py-1.5 text-start text-sm transition-colors hover:bg-accent hover:text-accent-foreground',
                // Active fill/weight/colour come from the one highlight
                // token via aria-current (index.css highlight system).
                !item.active && 'text-muted-foreground',
              )}
              onClick={item.onSelect}
              onMouseEnter={item.prefetch}
              onFocus={item.prefetch}
            >
              <span className="min-w-0 flex-1 truncate text-start">{item.label}</span>
              {item.modifiedCount ? (
                <span
                  role="img"
                  className="shrink-0 rounded-full bg-primary/15 px-1.5 text-caption font-medium text-primary"
                  aria-label={`${item.modifiedCount} modified`}
                >
                  {item.modifiedCount}
                </span>
              ) : null}
            </Button>
          </div>
        ))}
      </nav>
      <Button
        variant="plain"
        size="none"
        type="button"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize settings navigation"
        aria-valuemin={SETTINGS_NAV_WIDTH_MIN_REM}
        aria-valuemax={SETTINGS_NAV_WIDTH_MAX_REM}
        aria-valuenow={shownWidthRem}
        className="absolute inset-y-0 end-0 w-1.5 cursor-col-resize touch-none hover:bg-accent focus-visible:bg-accent"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={onKeyDown}
        onDoubleClick={() => onWidthChange(null)}
      />
    </div>
  );
}
