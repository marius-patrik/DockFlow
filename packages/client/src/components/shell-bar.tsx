import { ShellRegion } from '@/components/shell-region';
import { isShellRegionHidden, SHELL_BARS, type ShellRegionId } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

/**
 * The one generic shell bar container (#1897): titlebar, toolbar bar
 * and status bar are instances of this component, driven by the
 * canonical SHELL_BARS definition (placement/orientation/order).
 * An empty or hidden bar renders nothing outside layout edit mode,
 * where it stays present as a drop target.
 */
export function ShellBar({
  bar,
  className = '',
  chromeAttrs,
}: {
  bar: ShellRegionId;
  className?: string;
  chromeAttrs?: Record<string, string | undefined>;
}) {
  const hidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, bar));
  const empty = useAppStore((state) => state.shellLayout.regions[bar].length === 0);
  const editMode = useAppStore((state) => state.shellEditMode);
  const def = SHELL_BARS.find((entry) => entry.id === bar);
  if ((hidden || empty) && !editMode) return null;
  const Tag = def?.placement === 'bottom' ? 'footer' : 'header';
  return (
    <Tag
      data-shell-bar={bar}
      data-shell-region-chrome={bar}
      {...chromeAttrs}
      className={`relative z-20 flex shrink-0 items-center px-(--shell-spacing) select-none ${className}`}
    >
      <ShellRegion region={bar} className="flex-1 gap-(--shell-spacing) self-stretch" />
    </Tag>
  );
}

/** Top bars in canonical order: titlebar, then the toolbar bar below it. */
export function TopShellBars({ titlebarHiddenBySetting }: { titlebarHiddenBySetting: boolean }) {
  const editMode = useAppStore((state) => state.shellEditMode);
  const bars = SHELL_BARS.filter((bar) => bar.placement === 'top').sort(
    (a, b) => a.order - b.order,
  );
  return (
    <>
      {bars.map((bar) =>
        bar.id === 'titlebar' && titlebarHiddenBySetting && !editMode ? null : (
          <ShellBar
            key={bar.id}
            bar={bar.id}
            chromeAttrs={bar.id === 'titlebar' ? { 'data-shell-titlebar': '' } : undefined}
            className={
              bar.id === 'titlebar'
                ? 'h-(--titlebar-height-px) bg-(--titlebar-background) text-(--titlebar-foreground) border-b border-(--titlebar-border)'
                : 'h-(--titlebar-height-px) bg-(--titlebar-background) text-(--titlebar-foreground) border-b border-(--titlebar-border)'
            }
          />
        ),
      )}
    </>
  );
}
