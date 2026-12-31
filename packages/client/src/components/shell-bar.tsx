import { ShellRegion } from '@/components/shell-region';
import {
  isShellRegionHidden,
  resolveShellBars,
  type ShellBarInstance,
  type ShellBarPlacement,
  shellBarOrientation,
} from '@/lib/shell-layout';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

/**
 * The one generic shell bar container (#1897): titlebar, toolbar bar,
 * status bar, activity bar and every user-added bar are instances of
 * this component, driven by the bar instances in the layout config
 * (placement/order data, canonical builtin set in SHELL_BARS). An
 * empty or hidden bar renders nothing outside layout edit mode, where
 * it stays present as a drop target.
 */
export function ShellBar({
  bar,
  className = '',
  chromeAttrs,
}: {
  bar: ShellBarInstance;
  className?: string;
  chromeAttrs?: Record<string, string | undefined>;
}) {
  const hidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, bar.id));
  const empty = useAppStore((state) => (state.shellLayout.regions[bar.id] ?? []).length === 0);
  const editMode = useAppStore((state) => state.shellEditMode);
  if ((hidden || empty) && !editMode) return null;
  const vertical = shellBarOrientation(bar.placement) === 'vertical';
  const Tag = bar.placement === 'bottom' ? 'footer' : vertical ? 'aside' : 'header';
  return (
    <Tag
      data-shell-bar={bar.id}
      data-shell-region-chrome={bar.id}
      {...(chromeAttrs ?? {})}
      className={`relative z-20 flex shrink-0 select-none ${
        vertical
          ? 'min-h-0 flex-col items-stretch py-(--shell-spacing)'
          : 'items-center px-(--shell-spacing)'
      } ${className}`}
    >
      <ShellRegion
        region={bar.id}
        className={
          vertical ? 'flex-1 gap-(--shell-spacing)' : 'flex-1 gap-(--shell-spacing) self-stretch'
        }
      />
    </Tag>
  );
}

const TOP_BAR_CLASS =
  'h-(--titlebar-height-px) bg-(--titlebar-background) text-(--titlebar-foreground) border-b border-(--titlebar-border)';
const BOTTOM_BAR_CLASS =
  'h-(--statusbar-height-px) bg-(--statusbar-background) text-(--statusbar-foreground) border-t border-(--statusbar-border)';
const SIDE_BAR_CLASS =
  'bg-(--sidebar-background) text-(--sidebar-foreground) border-(--sidebar-border)';

/** Bars at one placement, in stack order. The activity bar at `side`
 * placement follows general.activityBarSide; user bars use left/right.
 * The sidebar column itself is AppSidebar, excluded by its caller. */
export function PlacementShellBars({
  placement,
  exclude = [],
  titlebarHiddenBySetting = false,
}: {
  placement: ShellBarPlacement;
  exclude?: string[];
  titlebarHiddenBySetting?: boolean;
}) {
  const shellLayout = useAppStore((state) => state.shellLayout);
  const bars = resolveShellBars(shellLayout);
  const editMode = useAppStore((state) => state.shellEditMode);
  const activityBarSide = useSetting<string>('general.activityBarSide');
  const atPlacement = bars
    .filter((bar) => {
      if (exclude.includes(bar.id)) return false;
      if (bar.placement === placement) return true;
      if (bar.placement !== 'side') return false;
      const side = bar.id === 'activitybar' && activityBarSide === 'right' ? 'right' : 'left';
      return placement === side;
    })
    .sort((a, b) => a.order - b.order);
  return (
    <>
      {atPlacement.map((bar) =>
        bar.id === 'titlebar' && titlebarHiddenBySetting && !editMode ? null : (
          <ShellBar
            key={bar.id}
            bar={bar}
            {...(bar.id === 'titlebar' ? { chromeAttrs: { 'data-shell-titlebar': '' } } : {})}
            className={
              placement === 'top'
                ? TOP_BAR_CLASS
                : placement === 'bottom'
                  ? BOTTOM_BAR_CLASS
                  : `${SIDE_BAR_CLASS} ${placement === 'left' ? 'border-e' : 'border-s'}`
            }
          />
        ),
      )}
    </>
  );
}

/** Top bars in order: titlebar, toolbar bar, then user top bars. */
export function TopShellBars({ titlebarHiddenBySetting }: { titlebarHiddenBySetting: boolean }) {
  return <PlacementShellBars placement="top" titlebarHiddenBySetting={titlebarHiddenBySetting} />;
}
