import { Button } from '@dockflow/lib/components/ui/button';
import {
  resolveSettingsNavWidth,
  SETTINGS_NAV_WIDTH_DEFAULT,
  SETTINGS_NAV_WIDTH_MAX,
  SETTINGS_NAV_WIDTH_MIN,
} from '@dockflow/lib/settings-intent-group';
import { cn } from 'cn';
import { useRef, useState } from 'react';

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
 * badges. The column is adjustable — drag its edge, arrow-key it when
 * focused, double-click to reset — and the width persists through
 * `general.settingsNavWidth` (never a hardcoded column width).
 */
export function SettingsNav({
  items,
  width,
  onWidthChange,
}: {
  items: SettingsNavItem[];
  width: number;
  onWidthChange: (width: number) => void;
}) {
  const navItems = items;
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const dragRef = useRef<{ startX: number; startWidth: number; rtl: boolean } | null>(null);
  const shownWidth = dragWidth ?? width;

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    dragRef.current = {
      startX: event.clientX,
      startWidth: width,
      rtl: event.currentTarget.closest('[dir="rtl"]') !== null,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const delta = (event.clientX - drag.startX) * (drag.rtl ? -1 : 1);
    setDragWidth(resolveSettingsNavWidth(drag.startWidth + delta));
  };
  const onPointerUp = () => {
    if (dragRef.current && dragWidth !== null) onWidthChange(dragWidth);
    dragRef.current = null;
    setDragWidth(null);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 16 : 4;
    const rtl = event.currentTarget.closest('[dir="rtl"]') !== null;
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = width + (rtl ? -step : step);
    else if (event.key === 'ArrowLeft') next = width + (rtl ? step : -step);
    else if (event.key === 'Home') next = SETTINGS_NAV_WIDTH_MIN;
    else if (event.key === 'End') next = SETTINGS_NAV_WIDTH_MAX;
    if (next === null) return;
    event.preventDefault();
    onWidthChange(resolveSettingsNavWidth(next));
  };

  return (
    <div className="relative flex shrink-0" style={{ width: shownWidth }}>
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
        aria-valuemin={SETTINGS_NAV_WIDTH_MIN}
        aria-valuemax={SETTINGS_NAV_WIDTH_MAX}
        aria-valuenow={shownWidth}
        className="absolute inset-y-0 end-0 w-1.5 cursor-col-resize touch-none hover:bg-accent focus-visible:bg-accent"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={onKeyDown}
        onDoubleClick={() => onWidthChange(SETTINGS_NAV_WIDTH_DEFAULT)}
      />
    </div>
  );
}
