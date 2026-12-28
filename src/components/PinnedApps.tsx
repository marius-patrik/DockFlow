import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, PinOff } from 'lucide-react';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, LayoutGrid, Settings } from '@/components/AnimatedIcon';
import { AccountMenu } from '@/components/AuthControls';
import { ActivityBarOmnibar } from '@/components/Omnibar';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PreviewCard, PreviewCardContent, PreviewCardTrigger } from '@/components/ui/preview-card';
import { useSession } from '@/lib/auth-client';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { clampDockDelay } from '@/lib/dock-rail/clamp-dock-delay';
import { magnificationScaleAt } from '@/lib/dock-rail/magnification-scale-at';
import { partitionRailOverflow } from '@/lib/dock-rail/partition-rail-overflow';
import { resolveRailOverflow } from '@/lib/dock-rail/resolve-rail-overflow';
import { resolveDockRecents } from '@/lib/dock-recents/resolve-dock-recents';
import {
  type DockSeparatorPlacement,
  resolveDockSeparatorPlacement,
  resolveDockSeparators,
} from '@/lib/dock-recents/resolve-dock-separators';
import { taskbarLabelsVisible } from '@/lib/dock-recents/resolve-taskbar-labels';
import {
  closePanelById,
  openPanel,
  PANEL_IDS,
  type PanelId,
  panelTitle,
  prefetchPanel,
} from '@/lib/layout';
import { useReducedMotion } from '@/lib/motion-preference';
import { clampPinnedHoverDelay } from '@/lib/pinned-hover/clamp-pinned-hover-delay';
import {
  type PinnedHoverActionId,
  resolvePinnedHoverCard,
} from '@/lib/pinned-hover/resolve-pinned-hover-card';
import {
  type PinnedHoverMode,
  resolvePinnedHoverMode,
} from '@/lib/pinned-hover/resolve-pinned-hover-mode';
import {
  isPinnedActivityBarSide,
  isPinnedDockAlign,
  isPinnedDockPosition,
  normalizePinnedPlacement,
  PINNED_PLACEMENTS,
  type PinnedDockAlign,
  type PinnedDockPosition,
  type PinnedPlacement,
} from '@/lib/pinned-placement';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import { resolveDockAttention } from '@/lib/transient-motion';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * Pinned apps surfaces (general.pinnedPlacement):
 * - sidebar: the pinned-list shell element (shell-elements.tsx)
 * - activity-bar: VS Code-style vertical icon bar on either edge,
 *   independent of the main sidebar's side, as a section of the one
 *   shell sidebar (docs/plans/one-shell-sidebar.md)
 * - activity-bar-top/bottom: horizontal activity bar; bottom +
 *   centred alignment + omnibar in the bar is the Windows taskbar
 *   look — general customisation, no taskbar component
 * - dock-floating: macOS-style floating dock (bottom/left/right,
 *   optional magnification)
 *
 * Every surface shares this file's button, badges, drag-reorder and
 * context actions, and marks the active app with
 * data-highlight-active so appearance.highlightStyle applies.
 */

export function usePinnedPlacement(): PinnedPlacement {
  const value = useSetting<string>('general.pinnedPlacement');
  return normalizePinnedPlacement(value);
}

function usePinnedApps() {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const panelMru = useAppStore((state) => state.panelMru);
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const unread = useQuery({
    ...trpc.integrations.githubUnreadNotificationCount.queryOptions(),
    enabled: Boolean(session),
    refetchInterval: 60_000,
    retry: false,
  });
  const githubUnreadCount = unread.data?.count ?? 0;
  const changedCount = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;
  const pinned = pinnedPanels.filter((id): id is PanelId =>
    (PANEL_IDS as readonly string[]).includes(id),
  );
  return {
    activePanelId,
    panelIds,
    panelMru,
    pinnedPanels,
    pinned,
    changedCount,
    githubUnreadCount,
  };
}

export function setPinnedPanels(next: string[]) {
  updateSettingsValues({ 'general.pinnedPanels': next });
}

/** Context actions for every pinned app, whichever surface renders it. */
export function usePinnedContextActions() {
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const placement = usePinnedPlacement();
  const dock = useDockSettings();
  const hoverMode = resolvePinnedHoverMode(useSetting<unknown>('general.pinnedHoverPreview')).mode;
  useContextActions(['sidebar-panel', 'pinned-app'], (target) => {
    const id = target.payload['panel-id'] as PanelId | undefined;
    if (!id || !(PANEL_IDS as readonly string[]).includes(id)) return null;
    const index = pinnedPanels.indexOf(id);
    const move = (delta: number) => {
      const next = [...pinnedPanels];
      const targetIndex = index + delta;
      if (index < 0 || targetIndex < 0 || targetIndex >= next.length) return;
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      setPinnedPanels(next);
    };
    return [
      { id: 'pinned.open', label: 'Open', onSelect: () => openPanel(id) },
      {
        id: 'pinned.move-earlier',
        label: 'Move earlier',
        icon: ArrowUp,
        disabled: index <= 0,
        onSelect: () => move(-1),
      },
      {
        id: 'pinned.move-later',
        label: 'Move later',
        icon: ArrowDown,
        disabled: index < 0 || index >= pinnedPanels.length - 1,
        onSelect: () => move(1),
      },
      {
        id: 'pinned.placement',
        label: 'Placement',
        submenu: PINNED_PLACEMENTS.map((option) => ({
          id: `pinned.placement.${option.value}`,
          label: option.label,
          checked: placement === option.value,
          onSelect: () => updateSettingsValues({ 'general.pinnedPlacement': option.value }),
        })),
      },
      ...(placement === 'dock-floating'
        ? [
            {
              id: 'pinned.dock',
              label: 'Dock',
              submenu: [
                ...(['bottom', 'left', 'right', 'top'] as PinnedDockPosition[]).map((position) => ({
                  id: `pinned.dock.position.${position}`,
                  label: `Position: ${position}`,
                  checked: dock.position === position,
                  onSelect: () => updateSettingsValues({ 'general.pinnedDockPosition': position }),
                })),
                ...(['start', 'center', 'end'] as PinnedDockAlign[]).map((align) => ({
                  id: `pinned.dock.align.${align}`,
                  label: `Align: ${align}`,
                  checked: dock.align === align,
                  onSelect: () => updateSettingsValues({ 'general.pinnedDockAlign': align }),
                })),
                {
                  id: 'pinned.dock.auto-hide',
                  label: 'Auto-hide',
                  checked: dock.autoHide,
                  onSelect: () =>
                    updateSettingsValues({ 'general.pinnedDockAutoHide': !dock.autoHide }),
                },
                {
                  id: 'pinned.dock.magnification',
                  label: 'Magnification',
                  checked: dock.magnification,
                  onSelect: () =>
                    updateSettingsValues({
                      'general.pinnedDockMagnification': !dock.magnification,
                    }),
                },
                {
                  id: 'pinned.dock.recents',
                  label: 'Recents section',
                  checked: dock.showRecents,
                  onSelect: () =>
                    updateSettingsValues({
                      'general.pinnedDockShowRecents': !dock.showRecents,
                    }),
                },
                ...(
                  ['before-settings', 'before-recents', 'both', 'none'] as DockSeparatorPlacement[]
                ).map((placement) => ({
                  id: `pinned.dock.separator.${placement}`,
                  label: `Separator: ${placement.replace('-', ' ')}`,
                  checked: dock.separator === placement,
                  onSelect: () =>
                    updateSettingsValues({ 'general.pinnedDockSeparator': placement }),
                })),
                {
                  id: 'pinned.dock.labels',
                  label: 'Labels',
                  checked: dock.dockLabels,
                  onSelect: () =>
                    updateSettingsValues({ 'general.pinnedDockShowLabels': !dock.dockLabels }),
                },
                {
                  id: 'pinned.dock.hover-preview',
                  label: 'Hover preview',
                  submenu: (
                    [
                      ['off', 'Off'],
                      ['preview', 'Preview card'],
                      ['jump-list', 'Jump list'],
                      ['both', 'Preview + jump list'],
                    ] as [PinnedHoverMode, string][]
                  ).map(([mode, label]) => ({
                    id: `pinned.dock.hover-preview.${mode}`,
                    label,
                    checked: hoverMode === mode,
                    onSelect: () => updateSettingsValues({ 'general.pinnedHoverPreview': mode }),
                  })),
                },
              ],
            },
          ]
        : []),
      {
        id: 'pinned.unpin',
        label: 'Unpin',
        icon: PinOff,
        separatorBefore: true,
        onSelect: () => setPinnedPanels(pinnedPanels.filter((entry) => entry !== id)),
      },
    ];
  });
}

/** HTML5 drag-reorder shared by all surfaces (live reorder, persist on drop). */
export function usePinnedDragReorder(pinnedPanels: string[]) {
  const dragging = useRef<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  return {
    dragId,
    propsFor: (id: PanelId) => ({
      draggable: true,
      onDragStart: (event: React.DragEvent) => {
        dragging.current = id;
        setDragId(id);
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', id);
      },
      onDragOver: (event: React.DragEvent) => {
        const from = dragging.current;
        if (!from || from === id) return;
        event.preventDefault();
        const next = pinnedPanels.filter((entry) => entry !== from);
        next.splice(next.indexOf(id), 0, from);
        useAppStore.getState().setPinnedPanels(next);
      },
      onDrop: (event: React.DragEvent) => event.preventDefault(),
      onDragEnd: () => {
        dragging.current = null;
        setDragId(null);
        setPinnedPanels(useAppStore.getState().pinnedPanels);
      },
    }),
  };
}

interface PinnedAppButtonProps {
  id: PanelId;
  active: boolean;
  open: boolean;
  badge: number;
  iconSize: number;
  buttonSize: number | string;
  tooltipSide: 'top' | 'right' | 'bottom' | 'left';
  label?: boolean | undefined;
  showIndicator?: boolean;
  buttonRadius?: string;
  hoverClassName?: string;
  scale?: number | undefined;
  transformOrigin?: string;
  dragging?: boolean;
  dragProps?: ReturnType<ReturnType<typeof usePinnedDragReorder>['propsFor']>;
  /** Floating dock only: play the attention animation on launch. */
  attentionEnabled?: boolean;
}

function PinnedAppButton({
  id,
  active,
  open,
  badge,
  iconSize,
  buttonSize,
  tooltipSide,
  label,
  showIndicator = true,
  buttonRadius,
  hoverClassName = 'hover:bg-accent hover:text-accent-foreground',
  scale = 1,
  transformOrigin,
  dragging,
  attentionEnabled,
  dragProps,
}: PinnedAppButtonProps) {
  const Icon = PANEL_ICONS[id];
  const hover = resolvePinnedHoverMode(useSetting<unknown>('general.pinnedHoverPreview'));
  const hoverDelay = clampPinnedHoverDelay(useSetting<unknown>('general.pinnedHoverDelay'));
  const tooltipsEnabled = useSetting<boolean>('appearance.tooltipsEnabled');
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const [cardOpen, setCardOpen] = useState(false);
  const attention = resolveDockAttention(useSetting<string>('general.pinnedDockAttention'));
  const [attentionRun, setAttentionRun] = useState(0);
  const button = (
    <button
      type="button"
      {...ctxAttrs('pinned-app', { 'panel-id': id, label: panelTitle(id) })}
      {...dragProps}
      data-highlight-active={active || undefined}
      aria-label={panelTitle(id)}
      aria-current={active || undefined}
      onClick={() => {
        if (attentionEnabled && attention !== 'none' && !open) setAttentionRun((run) => run + 1);
        openPanel(id);
      }}
      onMouseEnter={() => prefetchPanel(id)}
      onFocus={() => prefetchPanel(id)}
      className={`relative flex shrink-0 items-center justify-center gap-1.5 rounded-(--radius) text-shell-foreground transition-[background-color,color,transform] duration-100 ${hoverClassName} ${
        label ? 'px-2' : ''
      } ${dragging ? 'opacity-40' : ''}`}
      style={
        {
          width: label ? undefined : buttonSize,
          height: buttonSize,
          minWidth: buttonSize,
          borderRadius: buttonRadius,
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin,
        } as CSSProperties
      }
    >
      <span
        key={attentionRun}
        data-dock-attention={attentionRun > 0 ? attention : undefined}
        onAnimationEnd={() => setAttentionRun(0)}
        className="flex items-center justify-center"
      >
        <Icon size={iconSize} animateOnHover />
      </span>
      {label ? <span className="text-xs whitespace-nowrap">{panelTitle(id)}</span> : null}
      {badge > 0 ? (
        <span
          data-activity-badge=""
          className="absolute top-1.5 right-1 rounded-full bg-primary px-1 text-[9px] leading-3.5 text-primary-foreground"
        >
          {badge}
        </span>
      ) : open && showIndicator ? (
        <span
          className="absolute bottom-0.5 left-1/2 -translate-x-1/2 rounded-full"
          style={{
            width: 'var(--dock-indicator-size, 4px)',
            height: 'var(--dock-indicator-size, 4px)',
            background: 'var(--dock-indicator-background, var(--primary))',
          }}
        />
      ) : null}
    </button>
  );
  if (hover.mode === 'off' || tooltipsEnabled === false) {
    return (
      <Tip content={panelTitle(id)} side={tooltipSide}>
        {button}
      </Tip>
    );
  }
  const pinned = pinnedPanels.includes(id);
  const card = resolvePinnedHoverCard({ open, active, pinned, badge });
  const runAction = (action: PinnedHoverActionId) => {
    setCardOpen(false);
    if (action === 'open') openPanel(id);
    else if (action === 'close') closePanelById(id);
    else if (action === 'pin') setPinnedPanels([...pinnedPanels, id]);
    else setPinnedPanels(pinnedPanels.filter((entry) => entry !== id));
  };
  return (
    <PreviewCard open={cardOpen} onOpenChange={setCardOpen}>
      <PreviewCardTrigger delay={hoverDelay} closeDelay={150} render={button} />
      <PreviewCardContent
        side={tooltipSide}
        data-pinned-hover-card=""
        style={{
          width: 'var(--pinned-hover-width)',
          borderRadius: 'var(--pinned-hover-radius)',
          padding: 'var(--pinned-hover-padding)',
          gap: 'var(--pinned-hover-gap)',
        }}
      >
        {hover.preview ? (
          <>
            <div
              data-pinned-hover-thumbnail=""
              className="flex items-center justify-center"
              style={{
                height: 'var(--pinned-hover-thumbnail-height)',
                borderRadius: 'calc(var(--pinned-hover-radius) - var(--pinned-hover-padding) / 2)',
                background: 'var(--pinned-hover-thumbnail-background)',
                color: 'var(--pinned-hover-thumbnail-foreground)',
              }}
            >
              <Icon size={20} />
            </div>
            <div className="flex min-w-0 items-baseline justify-between gap-2">
              <span className="truncate font-medium">{panelTitle(id)}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{card.stateLabel}</span>
            </div>
            {card.badgeLabel ? (
              <div className="text-xs text-muted-foreground">{card.badgeLabel}</div>
            ) : null}
          </>
        ) : (
          <div className="truncate font-medium">{panelTitle(id)}</div>
        )}
        {hover.jumpList ? (
          <div className="flex flex-col" role="menu" aria-label={`${panelTitle(id)} jump list`}>
            {card.actions.map((action) => (
              <button
                key={action.id}
                type="button"
                role="menuitem"
                data-pinned-hover-action={action.id}
                onClick={() => runAction(action.id)}
                className="rounded-sm px-2 py-1 text-left text-sm hover:bg-accent hover:text-accent-foreground"
              >
                {action.label}
              </button>
            ))}
          </div>
        ) : null}
      </PreviewCardContent>
    </PreviewCard>
  );
}

function ExtraButton({
  label,
  tooltipSide,
  buttonSize,
  onClick,
  className,
  children,
}: {
  label: string;
  tooltipSide: 'top' | 'right' | 'bottom' | 'left';
  buttonSize: number | string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tip content={label} side={tooltipSide}>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className={`flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground ${className ?? ''}`}
        style={
          className
            ? { minWidth: buttonSize, height: buttonSize }
            : { width: buttonSize, height: buttonSize }
        }
      >
        {children}
      </button>
    </Tip>
  );
}

/** Measured extent of an element along one axis (rail overflow menu). */
function useAxisExtent(axis: 'width' | 'height', enabled: boolean) {
  const ref = useRef<HTMLElement | null>(null);
  const [extent, setExtent] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    const measure = () => setExtent(axis === 'width' ? element.clientWidth : element.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [axis, enabled]);
  return { ref, extent };
}

function computedPx(element: HTMLElement | null, name: string, fallback: number): number {
  if (!element) return fallback;
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Overflow button + menu for general.railOverflow = menu: the pinned
 * tail that does not fit, with icon/title/badge/active state.
 */
function RailOverflowMenu({
  overflow,
  activePanelId,
  panelIds,
  changedCount,
  githubUnreadCount,
  buttonSize,
  iconSize,
  horizontal,
  menuSide,
}: {
  overflow: PanelId[];
  activePanelId: string | null;
  panelIds: string[];
  changedCount: number;
  githubUnreadCount: number;
  buttonSize: number | string;
  iconSize: number;
  horizontal: boolean;
  menuSide: 'top' | 'right' | 'bottom' | 'left';
}) {
  const { t } = useTranslation();
  if (overflow.length === 0) return null;
  const label = t('launchpad.railOverflowMore', { defaultValue: 'More pinned apps' });
  const Chevron = horizontal ? ChevronRight : ChevronDown;
  return (
    <DropdownMenu>
      <Tip content={label} side={menuSide}>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              data-rail-overflow-button=""
              aria-label={label}
              className="relative flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              style={{ width: buttonSize, height: buttonSize }}
            >
              <Chevron size={iconSize} animateOnHover />
              <span className="absolute top-1 right-1 rounded-full bg-primary px-1 text-[9px] leading-3.5 text-primary-foreground">
                {overflow.length}
              </span>
            </button>
          }
        />
      </Tip>
      <DropdownMenuContent side={menuSide} align="start" className="w-52">
        {overflow.map((id) => {
          const Icon = PANEL_ICONS[id];
          const badge = id === 'git' ? changedCount : id === 'github' ? githubUnreadCount : 0;
          const isActive = activePanelId === id;
          return (
            <DropdownMenuItem
              key={id}
              data-highlight-active={isActive || undefined}
              aria-checked={isActive}
              onClick={() => openPanel(id)}
              onMouseEnter={() => prefetchPanel(id)}
            >
              <Icon size={16} />
              <span className="flex-1">{panelTitle(id)}</span>
              {badge > 0 ? <span className="text-xs text-muted-foreground">{badge}</span> : null}
              {panelIds.includes(id) ? (
                <span
                  aria-hidden
                  className="size-1.5 rounded-full"
                  style={{ background: 'var(--dock-indicator-background, var(--primary))' }}
                />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function useEditOutline() {
  const editMode = useAppStore((state) => state.shellEditMode);
  return editMode ? 'outline-1 outline-dashed outline-offset-1 outline-muted-foreground/40' : '';
}

/** Dock/taskbar section separator (general.pinnedDockSeparator). */
function DockSeparator({ horizontal }: { horizontal: boolean }) {
  return (
    <div
      aria-hidden
      data-dock-separator=""
      className={`shrink-0 ${horizontal ? 'mx-0.5 h-8 w-px self-center' : 'my-0.5 h-px w-8 self-center'}`}
      style={{ background: 'var(--dock-separator)' }}
    />
  );
}

/** Measured extent of an element along one axis (rail overflow menu). */
function useAxisExtent(axis: 'width' | 'height', enabled: boolean) {
  const ref = useRef<HTMLElement | null>(null);
  const [extent, setExtent] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    const measure = () => setExtent(axis === 'width' ? element.clientWidth : element.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [axis, enabled]);
  return { ref, extent };
}

function computedPx(element: HTMLElement | null, name: string, fallback: number): number {
  if (!element) return fallback;
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Overflow button + menu for general.railOverflow = menu: the pinned
 * tail that does not fit, with icon/title/badge/active state.
 */
function RailOverflowMenu({
  overflow,
  activePanelId,
  panelIds,
  changedCount,
  githubUnreadCount,
  buttonSize,
  iconSize,
  horizontal,
  menuSide,
}: {
  overflow: PanelId[];
  activePanelId: string | null;
  panelIds: string[];
  changedCount: number;
  githubUnreadCount: number;
  buttonSize: number | string;
  iconSize: number;
  horizontal: boolean;
  menuSide: 'top' | 'right' | 'bottom' | 'left';
}) {
  const { t } = useTranslation();
  if (overflow.length === 0) return null;
  const label = t('launchpad.railOverflowMore', { defaultValue: 'More pinned apps' });
  const Chevron = horizontal ? ChevronRight : ChevronDown;
  return (
    <DropdownMenu>
      <Tip content={label} side={menuSide}>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              data-rail-overflow-button=""
              aria-label={label}
              className="relative flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              style={{ width: buttonSize, height: buttonSize }}
            >
              <Chevron size={iconSize} animateOnHover />
              <span className="absolute top-1 right-1 rounded-full bg-primary px-1 text-[9px] leading-3.5 text-primary-foreground">
                {overflow.length}
              </span>
            </button>
          }
        />
      </Tip>
      <DropdownMenuContent side={menuSide} align="start" className="w-52">
        {overflow.map((id) => {
          const Icon = PANEL_ICONS[id];
          const badge = id === 'git' ? changedCount : id === 'github' ? githubUnreadCount : 0;
          const isActive = activePanelId === id;
          return (
            <DropdownMenuItem
              key={id}
              data-highlight-active={isActive || undefined}
              aria-checked={isActive}
              onClick={() => openPanel(id)}
              onMouseEnter={() => prefetchPanel(id)}
            >
              <Icon size={16} />
              <span className="flex-1">{panelTitle(id)}</span>
              {badge > 0 ? <span className="text-xs text-muted-foreground">{badge}</span> : null}
              {panelIds.includes(id) ? (
                <span
                  aria-hidden
                  className="size-1.5 rounded-full"
                  style={{ background: 'var(--dock-indicator-background, var(--primary))' }}
                />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** VS Code-style activity rail: a section of the one shell sidebar,
 * rendered inside AppSidebar (never a separate surface). Geometry/
 * colours come from --activitybar-* theme vars (defaults: 44px bar,
 * 40px buttons, 20px icons; VS Code profile pins 48/48/24, zero gap,
 * dimmed inactive icons, white active edge border). Account and
 * settings sit at the bottom unless the sidebar content column
 * already carries the account element (one account control). */
export function PinnedActivityBar({
  side: sideProp,
  showAccountFoot = true,
}: {
  side?: 'left' | 'right' | undefined;
  showAccountFoot?: boolean | undefined;
} = {}) {
  // workbench.activityBarCompact: 0.75x themed geometry.
  const compact = useSetting<boolean>('workbench.activityBarCompact') === true;
  const barWidth = compact ? 'calc(var(--activitybar-width) * 0.75)' : 'var(--activitybar-width)';
  const buttonSize = compact
    ? 'calc(var(--activitybar-button-size) * 0.75)'
    : 'var(--activitybar-button-size)';
  const railOverflow = resolveRailOverflow(useSetting<string>('general.railOverflow'));
  const sideSetting = useSetting<string>('general.activityBarSide');
  const side = sideProp ?? (isPinnedActivityBarSide(sideSetting) ? sideSetting : 'left');
  const { activePanelId, panelIds, pinnedPanels, pinned, changedCount, githubUnreadCount } =
    usePinnedApps();
  const drag = usePinnedDragReorder(pinnedPanels);
  const outline = useEditOutline();
  const SettingsIcon = PANEL_ICONS.settings;
  const rail = useAxisExtent('height', railOverflow === 'menu');
  const partition =
    railOverflow === 'menu' && rail.extent > 0
      ? partitionRailOverflow({
          ids: pinned,
          activeId: activePanelId,
          available: rail.extent,
          itemExtent:
            computedPx(rail.ref.current, '--activitybar-button-size', 40) * (compact ? 0.75 : 1),
          gap: computedPx(rail.ref.current, '--activitybar-gap', 0),
        })
      : { visible: pinned, overflow: [] as PanelId[] };
  return (
    <nav
      aria-label="Pinned apps"
      data-pinned-surface="activity-bar"
      data-shell-sidebar-rail=""
      data-compact={compact || undefined}
      data-rail-overflow={railOverflow}
      data-side={side}
      data-shell-element="pinned-list"
      className={`flex shrink-0 flex-col items-center bg-(--activitybar-background) text-(--activitybar-foreground) ${outline}`}
      style={{
        paddingTop: 'var(--activitybar-padding-top, var(--shell-spacing))',
        paddingBottom: 'var(--activitybar-padding-bottom, var(--shell-spacing))',
        width: barWidth,
        gap: 'var(--activitybar-gap)',
        paddingLeft: side === 'left' ? `calc((${barWidth} - ${buttonSize}) / 2)` : 0,
        paddingRight: side === 'right' ? `calc((${barWidth} - ${buttonSize}) / 2)` : 0,
      }}
    >
      <ActivityBarOmnibar orientation="vertical" />
      <div
        ref={(element) => {
          rail.ref.current = element;
        }}
        className="flex min-h-0 flex-1 flex-col items-center"
        style={{ gap: 'var(--activitybar-gap)' }}
      >
        {partition.visible.map((id) => (
          <PinnedAppButton
            key={id}
            id={id}
            active={activePanelId === id}
            open={panelIds.includes(id)}
            badge={id === 'git' ? changedCount : id === 'github' ? githubUnreadCount : 0}
            iconSize={compact ? 16 : 20}
            buttonSize={buttonSize}
            tooltipSide={side === 'left' ? 'right' : 'left'}
            dragging={drag.dragId === id}
            dragProps={drag.propsFor(id)}
          />
        ))}
        <RailOverflowMenu
          overflow={partition.overflow}
          activePanelId={activePanelId}
          panelIds={panelIds}
          changedCount={changedCount}
          githubUnreadCount={githubUnreadCount}
          buttonSize={buttonSize}
          iconSize={compact ? 16 : 20}
          horizontal={false}
          menuSide={side === 'left' ? 'right' : 'left'}
        />
      </div>
      {showAccountFoot ? (
        <>
          <div
            className={`flex shrink-0 items-center justify-center [&_button]:size-(--activitybar-button-size) ${compact ? '[&_button]:size-[calc(var(--activitybar-button-size)*0.75)] [&_svg]:size-4' : '[&_svg]:size-5'}`}
          >
            <AccountMenu variant="activity" />
          </div>
          <ExtraButton
            label="Settings"
            tooltipSide={side === 'left' ? 'right' : 'left'}
            buttonSize={buttonSize}
            onClick={() => openPanel('settings')}
          >
            <SettingsIcon size={compact ? 16 : 20} />
          </ExtraButton>
        </>
      ) : null}
    </nav>
  );
}

function useDockSettings() {
  const positionSetting = useSetting<string>('general.pinnedDockPosition');
  const alignSetting = useSetting<string>('general.pinnedDockAlign');
  const offsetSetting = useSetting<number>('general.pinnedDockOffset');
  const sizeSetting = useSetting<number>('general.pinnedDockSize');
  const magnification = useSetting<boolean>('general.pinnedDockMagnification');
  const magnificationScale = useSetting<number>('general.pinnedDockMagnificationScale');
  const falloffSetting = useSetting<number>('general.pinnedDockMagnificationFalloff');
  const autoHide = useSetting<boolean>('general.pinnedDockAutoHide');
  const revealDelaySetting = useSetting<number>('general.pinnedDockAutoHideRevealDelay');
  const hideDelaySetting = useSetting<number>('general.pinnedDockAutoHideHideDelay');
  const railOverflowSetting = useSetting<string>('general.railOverflow');
  const dockLabels = useSetting<boolean>('general.pinnedDockShowLabels');
  const runningIndicator = useSetting<boolean>('general.pinnedDockRunningIndicator');
  const showSettings = useSetting<boolean>('general.pinnedDockShowSettings');
  const labels = useSetting<unknown>('general.activityBarLabels');
  const showRecents = useSetting<boolean>('general.pinnedDockShowRecents');
  const recentsCount = useSetting<number>('general.pinnedDockRecentsCount');
  const separator = useSetting<string>('general.pinnedDockSeparator');
  return {
    position: (isPinnedDockPosition(positionSetting)
      ? positionSetting
      : 'bottom') as PinnedDockPosition,
    align: (isPinnedDockAlign(alignSetting) ? alignSetting : 'center') as PinnedDockAlign,
    offset: typeof offsetSetting === 'number' ? Math.min(64, Math.max(0, offsetSetting)) : 4,
    size: typeof sizeSetting === 'number' ? Math.min(128, Math.max(16, sizeSetting)) : 44,
    magnification: magnification !== false,
    magnificationScale:
      typeof magnificationScale === 'number'
        ? Math.min(2.5, Math.max(1, magnificationScale))
        : 1.55,
    magnificationFalloff:
      typeof falloffSetting === 'number' ? Math.min(6, Math.max(0.5, falloffSetting)) : 2.2,
    autoHide: autoHide === true,
    revealDelay: clampDockDelay(revealDelaySetting),
    hideDelay: clampDockDelay(hideDelaySetting),
    railOverflow: resolveRailOverflow(railOverflowSetting),
    dockLabels: dockLabels === true,
    runningIndicator: runningIndicator !== false,
    showSettings: showSettings !== false,
    labels,
    showRecents: showRecents === true,
    recentsCount,
    separator: resolveDockSeparatorPlacement(separator),
  };
}

/** Dock placement geometry: edge offset, alignment, auto-hide slide. */
function dockGeometry(
  position: PinnedDockPosition,
  align: PinnedDockAlign,
  offset: number,
  hidden: boolean,
) {
  const horizontal = position === 'bottom' || position === 'top';
  const alignClass = horizontal
    ? { start: 'left-0', center: 'left-1/2 -translate-x-1/2', end: 'right-0' }[align]
    : { start: 'top-0', center: 'top-1/2 -translate-y-1/2', end: 'bottom-0' }[align];
  const edgeStyle: CSSProperties = { [position]: offset };
  const marginKey = horizontal
    ? align === 'start'
      ? 'marginLeft'
      : 'marginRight'
    : align === 'start'
      ? 'marginTop'
      : 'marginBottom';
  const alignStyle: CSSProperties = align === 'center' ? {} : { [marginKey]: offset };
  const hideAxis = horizontal ? 'translateY' : 'translateX';
  const hideSign = position === 'bottom' || position === 'right' ? 1 : -1;
  const hideTransform = hidden
    ? `${hideAxis}(calc(${hideSign * 100}% + ${hideSign * (offset - 2)}px))`
    : undefined;
  const tooltipSide = { bottom: 'top', top: 'bottom', left: 'right', right: 'left' }[position] as
    | 'top'
    | 'right'
    | 'bottom'
    | 'left';
  const origin = `${position} center`;
  return { alignClass, edgeStyle, alignStyle, hideTransform, tooltipSide, origin };
}

/**
 * Floating dock overlay. Behaviour is general.pinnedDock* settings
 * (position incl. top, align, edge offset, size, magnification +
 * scale, auto-hide, labels, running indicator, settings button);
 * the painted surface is --dock-* theme vars. The offset is from the
 * window edge only: the dock floats over the main area like the
 * macOS Dock and never stacks on the status bar height (that made
 * it float a bar-height too high, worst when the bar is hidden).
 * Auto-hide slides it off-edge, revealing on edge hover/focus.
 */
export function PinnedFloatingDock() {
  const dock = useDockSettings();
  const { position, align, offset, size } = dock;
  // Magnification is JS hover motion: the resolved motion preference
  // (appearance.motion + OS reduced-motion) gates it without rewriting
  // the general.pinnedDockMagnification setting.
  const reducedMotion = useReducedMotion();
  const magnification = dock.magnification && !reducedMotion;
  const {
    activePanelId,
    panelIds,
    panelMru,
    pinnedPanels,
    pinned,
    changedCount,
    githubUnreadCount,
  } = usePinnedApps();
  const drag = usePinnedDragReorder(pinnedPanels);
  const outline = useEditOutline();
  const recents = (
    dock.showRecents
      ? resolveDockRecents({
          pinned,
          open: panelIds,
          mru: panelMru,
          count: dock.recentsCount,
        })
      : []
  ).filter((id): id is PanelId => (PANEL_IDS as readonly string[]).includes(id));
  const separators = resolveDockSeparators({
    placement: dock.separator,
    hasRecents: recents.length > 0,
    showSettings: dock.showSettings,
  });
  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  useEffect(() => {
    if (dock.railOverflow !== 'menu') return;
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    onResize();
    return () => window.removeEventListener('resize', onResize);
  }, [dock.railOverflow]);
  const horizontalDock = position === 'bottom' || position === 'top';
  const partition =
    dock.railOverflow === 'menu'
      ? partitionRailOverflow({
          ids: pinned,
          activeId: activePanelId,
          available: (horizontalDock ? viewport.width : viewport.height) - 2 * offset - 16,
          itemExtent: size,
          gap: 4,
          reserved:
            (recents.length + (dock.showSettings ? 1 : 0)) * (size + 4) +
            (separators.beforeRecents || separators.beforeSettings ? 9 : 0),
        })
      : { visible: pinned, overflow: [] as PanelId[] };
  const [scales, setScales] = useState<Record<string, number>>({});
  const [revealed, setRevealed] = useState(false);
  const revealTimer = useRef<number | undefined>(undefined);
  const hideTimer = useRef<number | undefined>(undefined);
  const clearTimers = () => {
    window.clearTimeout(revealTimer.current);
    window.clearTimeout(hideTimer.current);
  };
  // Auto-hide delays (general.pinnedDockAutoHide*Delay): pointer reveal
  // and hide wait the configured rest time; focus reveals immediately.
  const scheduleReveal = () => {
    window.clearTimeout(hideTimer.current);
    if (dock.revealDelay > 0 && !revealed) {
      revealTimer.current = window.setTimeout(() => setRevealed(true), dock.revealDelay);
    } else setRevealed(true);
  };
  const scheduleHide = () => {
    window.clearTimeout(revealTimer.current);
    if (dock.hideDelay > 0) {
      hideTimer.current = window.setTimeout(() => setRevealed(false), dock.hideDelay);
    } else setRevealed(false);
  };
  const horizontal = position === 'bottom' || position === 'top';

  const onMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    if (!magnification) return;
    const next: Record<string, number> = {};
    for (const child of event.currentTarget.querySelectorAll<HTMLElement>('[data-ctx-panel-id]')) {
      const rect = child.getBoundingClientRect();
      const centre = horizontal ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
      const distance = Math.abs((horizontal ? event.clientX : event.clientY) - centre);
      next[child.dataset.ctxPanelId ?? ''] = magnificationScaleAt(
        distance,
        size,
        dock.magnificationFalloff,
        dock.magnificationScale,
      );
    }
    setScales(next);
  };

  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  useEffect(() => {
    if (dock.railOverflow !== 'menu') return;
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    onResize();
    return () => window.removeEventListener('resize', onResize);
  }, [dock.railOverflow]);
  const partition =
    dock.railOverflow === 'menu'
      ? partitionRailOverflow({
          ids: pinned,
          activeId: activePanelId,
          available: (horizontal ? viewport.width : viewport.height) - 2 * offset - 16,
          itemExtent: size,
          gap: 4,
          reserved:
            (recents.length + (dock.showSettings ? 1 : 0)) * (size + 4) +
            (separators.beforeRecents || separators.beforeSettings ? 9 : 0),
        })
      : { visible: pinned, overflow: [] as PanelId[] };
  const geo = dockGeometry(position, align, offset, dock.autoHide && !revealed);
  return (
    <nav
      aria-label="Pinned apps dock"
      data-pinned-surface="dock-floating"
      data-rail-overflow={dock.railOverflow}
      data-shell-element="pinned-list"
      data-dock-position={position}
      data-dock-align={align}
      onMouseMove={onMouseMove}
      onMouseEnter={scheduleReveal}
      onMouseLeave={() => {
        setScales({});
        scheduleHide();
      }}
      onFocus={() => {
        clearTimers();
        setRevealed(true);
      }}
      onBlur={scheduleHide}
      className={`fixed z-40 flex items-end border backdrop-blur-(--dock-blur) backdrop-saturate-(--material-saturation) transition-transform duration-(--motion-duration-dock) ease-(--motion-ease-dock) ${horizontal ? 'flex-row' : 'flex-col'} ${geo.alignClass} ${outline}`}
      style={{
        ...geo.edgeStyle,
        ...geo.alignStyle,
        gap: 'var(--dock-gap)',
        padding: 'var(--dock-padding)',
        borderRadius: 'var(--dock-radius)',
        borderWidth: 'var(--dock-border-width)',
        borderColor: 'var(--dock-border)',
        background: 'var(--dock-background)',
        color: 'var(--dock-foreground)',
        boxShadow: 'var(--dock-shadow)',
        transform: geo.hideTransform,
      }}
    >
      {partition.visible.map((id) => (
        <PinnedAppButton
          key={id}
          id={id}
          active={activePanelId === id}
          open={panelIds.includes(id)}
          badge={id === 'git' ? changedCount : id === 'github' ? githubUnreadCount : 0}
          iconSize={size < 36 ? 16 : 20}
          buttonSize={size}
          tooltipSide={geo.tooltipSide}
          label={dock.dockLabels}
          showIndicator={dock.runningIndicator}
          buttonRadius="var(--dock-button-radius)"
          hoverClassName="hover:bg-(--dock-button-hover-background)"
          attentionEnabled
          scale={magnification ? (scales[id] ?? 1) : 1}
          transformOrigin={geo.origin}
          dragging={drag.dragId === id}
          dragProps={drag.propsFor(id)}
        />
      ))}
      <RailOverflowMenu
        overflow={partition.overflow}
        activePanelId={activePanelId}
        panelIds={panelIds}
        changedCount={changedCount}
        githubUnreadCount={githubUnreadCount}
        buttonSize={size}
        iconSize={Math.round(size * 0.55)}
        horizontal={horizontal}
        menuSide={geo.tooltipSide}
      />
      {separators.beforeRecents ? <DockSeparator horizontal={horizontal} /> : null}
      {recents.map((id) => (
        <PinnedAppButton
          key={`recent-${id}`}
          id={id}
          active={activePanelId === id}
          open
          badge={id === 'git' ? changedCount : id === 'github' ? githubUnreadCount : 0}
          iconSize={size < 36 ? 16 : 20}
          buttonSize={size}
          tooltipSide={geo.tooltipSide}
          label={dock.dockLabels}
          showIndicator={dock.runningIndicator}
          buttonRadius="var(--dock-button-radius)"
          hoverClassName="hover:bg-(--dock-button-hover-background)"
          scale={magnification ? (scales[id] ?? 1) : 1}
          transformOrigin={geo.origin}
        />
      ))}
      <RailOverflowMenu
        overflow={partition.overflow}
        activePanelId={activePanelId}
        panelIds={panelIds}
        changedCount={changedCount}
        githubUnreadCount={githubUnreadCount}
        buttonSize={size}
        iconSize={Math.round(size * 0.55)}
        horizontal={horizontal}
        menuSide={geo.tooltipSide}
      />
      {dock.showSettings ? (
        <>
          {separators.beforeSettings ? <DockSeparator horizontal={horizontal} /> : null}
          <ExtraButton
            label="Settings"
            tooltipSide={geo.tooltipSide}
            buttonSize={size}
            onClick={() => openPanel('settings')}
          >
            <Settings size={size < 36 ? 16 : 20} animateOnHover />
          </ExtraButton>
        </>
      ) : null}
    </nav>
  );
}

/**
 * Always-mounted pinned surface host: registers context actions for
 * every placement, renders the floating dock (overlay) and the
 * horizontal activity bars (in flow; bottom placement is the
 * taskbar). The vertical activity bar renders in the shell row from
 * App so it takes layout space at its edge.
 */
/**
 * Horizontal activity bar (VS Code workbench.activityBar.location:
 * top/bottom). Same buttons/colours as the side bar, in a row;
 * account + settings at the trailing end. Button size follows
 * --activitybar-button-size capped by the row height var.
 */
export function PinnedActivityBarHorizontal({ position }: { position: 'top' | 'bottom' }) {
  const compact = useSetting<boolean>('workbench.activityBarCompact') === true;
  const barHeight = compact
    ? 'calc(var(--activitybar-horizontal-height, 35px) * 0.75)'
    : 'var(--activitybar-horizontal-height, 35px)';
  const buttonSize = compact
    ? 'min(calc(var(--activitybar-button-size) * 0.75), calc(var(--activitybar-horizontal-height, 35px) * 0.75))'
    : 'min(var(--activitybar-button-size), var(--activitybar-horizontal-height, 35px))';
  const railOverflow = resolveRailOverflow(useSetting<string>('general.railOverflow'));
  const align = useSetting<string>('general.activityBarAlign');
  const startButton = useSetting<boolean>('general.activityBarStartButton');
  const dock = useDockSettings();
  const {
    activePanelId,
    panelIds,
    panelMru,
    pinnedPanels,
    pinned,
    changedCount,
    githubUnreadCount,
  } = usePinnedApps();
  const barRef = useRef<HTMLElement | null>(null);
  const [barWidth, setBarWidth] = useState(0);
  useEffect(() => {
    const element = barRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setBarWidth(element.clientWidth));
    observer.observe(element);
    setBarWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);
  const recents = (
    dock.showRecents
      ? resolveDockRecents({ pinned, open: panelIds, mru: panelMru, count: dock.recentsCount })
      : []
  ).filter((id): id is PanelId => (PANEL_IDS as readonly string[]).includes(id));
  const labels = taskbarLabelsVisible({
    mode: dock.labels,
    itemCount: pinned.length + recents.length,
    availableWidth: barWidth,
  });
  const separators = resolveDockSeparators({
    placement: dock.separator,
    hasRecents: recents.length > 0,
    showSettings: false,
  });
  const rail = useAxisExtent('width', railOverflow === 'menu');
  const partition =
    railOverflow === 'menu' && rail.extent > 0
      ? partitionRailOverflow({
          ids: pinned,
          activeId: activePanelId,
          available: rail.extent,
          itemExtent: labels
            ? 112
            : Math.min(
                computedPx(rail.ref.current, '--activitybar-button-size', 40) *
                  (compact ? 0.75 : 1),
                computedPx(rail.ref.current, '--activitybar-horizontal-height', 35) *
                  (compact ? 0.75 : 1),
              ),
          gap: computedPx(rail.ref.current, '--activitybar-gap', 0),
          reserved: recents.length * 40,
        })
      : { visible: pinned, overflow: [] as PanelId[] };
  const drag = usePinnedDragReorder(pinnedPanels);
  const outline = useEditOutline();
  const SettingsIcon = PANEL_ICONS.settings;
  const rail = useAxisExtent('width', railOverflow === 'menu');
  const partition =
    railOverflow === 'menu' && rail.extent > 0
      ? partitionRailOverflow({
          ids: pinned,
          activeId: activePanelId,
          available: rail.extent,
          itemExtent: labels
            ? 112
            : Math.min(
                computedPx(rail.ref.current, '--activitybar-button-size', 40) *
                  (compact ? 0.75 : 1),
                computedPx(rail.ref.current, '--activitybar-horizontal-height', 35) *
                  (compact ? 0.75 : 1),
              ),
          gap: computedPx(rail.ref.current, '--activitybar-gap', 0),
          reserved: recents.length * 40 + (separators.beforeRecents ? 9 : 0),
        })
      : { visible: pinned, overflow: [] as PanelId[] };
  return (
    <nav
      ref={barRef}
      aria-label="Pinned apps"
      data-pinned-surface="activity-bar-horizontal"
      data-compact={compact || undefined}
      data-rail-overflow={railOverflow}
      data-side={position}
      data-shell-element="pinned-list"
      className={`flex shrink-0 items-center text-(--activitybar-foreground) ${outline}`}
      style={{
        background: 'var(--activitybar-background)',
        height: barHeight,
        gap: 'var(--activitybar-gap)',
        paddingInline: 'var(--shell-spacing)',
        borderBottom:
          position === 'top'
            ? 'var(--activitybar-border-width) solid var(--activitybar-border)'
            : undefined,
        borderTop:
          position === 'bottom'
            ? 'var(--activitybar-border-width) solid var(--activitybar-border)'
            : undefined,
      }}
    >
      <ActivityBarOmnibar />
      {startButton ? (
        <ExtraButton
          label="Apps / command palette"
          tooltipSide={position === 'top' ? 'bottom' : 'top'}
          buttonSize={buttonSize}
          className="activitybar-start-button"
          onClick={() => window.dispatchEvent(new Event('dockflow:open-palette'))}
        >
          <LayoutGrid size={20} animateOnHover />
        </ExtraButton>
      ) : null}
      <div
        ref={(element) => {
          rail.ref.current = element;
        }}
        className="flex min-w-0 flex-1 items-center"
        style={{
          gap: 'var(--activitybar-gap)',
          justifyContent: align === 'center' ? 'center' : 'flex-start',
        }}
      >
        {partition.visible.map((id) => (
          <PinnedAppButton
            key={id}
            id={id}
            active={activePanelId === id}
            open={panelIds.includes(id)}
            badge={id === 'git' ? changedCount : id === 'github' ? githubUnreadCount : 0}
            iconSize={compact ? 16 : 20}
            buttonSize={buttonSize}
            tooltipSide={position === 'top' ? 'bottom' : 'top'}
            label={labels}
            dragging={drag.dragId === id}
            dragProps={drag.propsFor(id)}
          />
        ))}
        {separators.beforeRecents ? <DockSeparator horizontal /> : null}
        {recents.map((id) => (
          <PinnedAppButton
            key={`recent-${id}`}
            id={id}
            active={activePanelId === id}
            open
            badge={id === 'git' ? changedCount : id === 'github' ? githubUnreadCount : 0}
            iconSize={compact ? 16 : 20}
            buttonSize={buttonSize}
            tooltipSide={position === 'top' ? 'bottom' : 'top'}
            label={labels}
          />
        ))}
        <RailOverflowMenu
          overflow={partition.overflow}
          activePanelId={activePanelId}
          panelIds={panelIds}
          changedCount={changedCount}
          githubUnreadCount={githubUnreadCount}
          buttonSize={buttonSize}
          iconSize={compact ? 16 : 20}
          horizontal
          menuSide={position === 'top' ? 'bottom' : 'top'}
        />
      </div>
      <div
        className={`flex shrink-0 items-center justify-center ${compact ? '[&_button]:size-[min(calc(var(--activitybar-button-size)*0.75),calc(var(--activitybar-horizontal-height,35px)*0.75))]' : '[&_button]:size-[min(var(--activitybar-button-size),var(--activitybar-horizontal-height,35px))]'}`}
      >
        <AccountMenu variant="activity" />
      </div>
      <ExtraButton
        label="Settings"
        tooltipSide={position === 'top' ? 'bottom' : 'top'}
        buttonSize={buttonSize}
        onClick={() => openPanel('settings')}
      >
        <SettingsIcon size={compact ? 16 : 20} />
      </ExtraButton>
    </nav>
  );
}

export function PinnedAppsHost({ position = 'bottom' }: { position?: 'top' | 'bottom' }) {
  usePinnedContextActions();
  const placement = usePinnedPlacement();
  if (position === 'top') {
    return placement === 'activity-bar-top' ? <PinnedActivityBarHorizontal position="top" /> : null;
  }
  if (placement === 'activity-bar-bottom') return <PinnedActivityBarHorizontal position="bottom" />;
  if (placement === 'dock-floating') return <PinnedFloatingDock />;
  return null;
}
 * - activity-bar: VS Code-style vertical icon bar on either edge,
 *   independent of the main sidebar's side, as a section of the one
 *   shell sidebar (docs/plans/one-shell-sidebar.md)
  const horizontalDock = position === 'bottom' || position === 'top';
          available: (horizontalDock ? viewport.width : viewport.height) - 2 * offset - 16,
          reserved: recents.length * 40 + (separators.beforeRecents ? 9 : 0),
          gap: 'var(--activitybar-gap)',
          justifyContent: align === 'center' ? 'center' : 'flex-start',
