/** Part 1 of 2 — split from ../PinnedApps.tsx; entry re-exports all parts. */
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, PinOff } from 'lucide-react';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight } from '@/components/AnimatedIcon';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PreviewCard, PreviewCardContent, PreviewCardTrigger } from '@/components/ui/preview-card';
import { dropIndicatorAttrs } from '@/lib/accessibility/drop-indicator-attrs';
import { handleRovingKeyDown } from '@/lib/accessibility/handle-roving-key-down';
import { useSession } from '@/lib/auth-client';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import type { DockSeparatorPlacement } from '@/lib/dock-recents/resolve-dock-separator-placement';
import {
  closePanelById,
  openPanel,
  PANEL_IDS,
  type PanelId,
  panelTitle,
  prefetchPanel,
} from '@/lib/layout';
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
import { useDockSettings } from './use-dock-settings';

export function usePinnedPlacement(): PinnedPlacement {
  const value = useSetting<string>('general.pinnedPlacement');
  return normalizePinnedPlacement(value);
}

export function usePinnedApps() {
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
      const currentItem = next[index];
      const nextItem = next[targetIndex];
      if (currentItem === undefined || nextItem === undefined) return;
      next[index] = nextItem;
      next[targetIndex] = currentItem;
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
  const [overId, setOverId] = useState<string | null>(null);
  return {
    dragId,
    propsFor: (id: PanelId) => ({
      draggable: true,
      // Insertion line on the landing edge: the live reorder inserts
      // the dragged icon immediately before the hovered one (UX §9).
      ...dropIndicatorAttrs(id, dragId, overId, { placement: 'before-inline' }),
      'data-drag-ghost': dragId === id || undefined,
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
        setOverId(id);
        const next = pinnedPanels.filter((entry) => entry !== from);
        next.splice(next.indexOf(id), 0, from);
        useAppStore.getState().setPinnedPanels(next);
      },
      onDrop: (event: React.DragEvent) => event.preventDefault(),
      onDragEnd: () => {
        dragging.current = null;
        setDragId(null);
        setOverId(null);
        setPinnedPanels(useAppStore.getState().pinnedPanels);
      },
    }),
  };
}

export interface PinnedAppButtonProps {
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

export function PinnedAppButton({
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
    <Button
      variant="plain"
      size={label ? 'none' : 'icon'}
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
          ...(label
            ? { height: buttonSize, minWidth: buttonSize }
            : {
                '--square-button-size':
                  typeof buttonSize === 'number' ? `${buttonSize}px` : buttonSize,
              }),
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
          className="absolute top-1.5 end-1 rounded-full bg-primary px-1 text-micro leading-badge text-primary-foreground"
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
    </Button>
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
                borderRadius:
                  'max(0px, calc(var(--pinned-hover-radius) - var(--pinned-hover-padding)))',
                background: 'var(--pinned-hover-thumbnail-background)',
                color: 'var(--pinned-hover-thumbnail-foreground)',
              }}
            >
              <Icon className="size-5" />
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
          <div
            className="flex flex-col"
            role="menu"
            aria-label={`${panelTitle(id)} jump list`}
            onKeyDown={(event) =>
              handleRovingKeyDown(event, '[role="menuitem"]', 'vertical', false)
            }
          >
            {card.actions.map((action, actionIndex) => (
              <Button
                variant="ghost"
                size="default"
                key={action.id}
                type="button"
                role="menuitem"
                tabIndex={actionIndex === 0 ? 0 : -1}
                data-pinned-hover-action={action.id}
                onClick={() => runAction(action.id)}
                className="rounded-sm px-2 py-1 text-start text-sm hover:bg-accent hover:text-accent-foreground"
              >
                {action.label}
              </Button>
            ))}
          </div>
        ) : null}
      </PreviewCardContent>
    </PreviewCard>
  );
}

export function ExtraButton({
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
      <Button
        variant="ghost"
        size={className ? 'default' : 'icon'}
        type="button"
        aria-label={label}
        onClick={onClick}
        className={`flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground ${className ?? ''}`}
        style={
          className
            ? { minWidth: buttonSize, height: buttonSize }
            : ({
                '--square-button-size':
                  typeof buttonSize === 'number' ? `${buttonSize}px` : buttonSize,
              } as React.CSSProperties)
        }
      >
        {children}
      </Button>
    </Tip>
  );
}

/** Measured extent of an element along one axis (rail overflow menu). */
export function useAxisExtent(axis: 'width' | 'height', enabled: boolean) {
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

export function computedPx(element: HTMLElement | null, name: string, fallback: number): number {
  if (!element) return fallback;
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Overflow button + menu for general.railOverflow = menu: the pinned
 * tail that does not fit, with icon/title/badge/active state.
 */
export function RailOverflowMenu({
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
            <Button
              variant="ghost"
              size="icon"
              type="button"
              data-rail-overflow-button=""
              aria-label={label}
              className="relative flex items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              style={
                {
                  '--square-button-size':
                    typeof buttonSize === 'number' ? `${buttonSize}px` : buttonSize,
                } as React.CSSProperties
              }
            >
              <Chevron size={iconSize} animateOnHover />
              <span className="absolute top-1 end-1 rounded-full bg-primary px-1 text-micro leading-badge text-primary-foreground">
                {overflow.length}
              </span>
            </Button>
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
              <Icon className="size-4" />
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

export function useEditOutline() {
  const editMode = useAppStore((state) => state.shellEditMode);
  return editMode
    ? 'outline-(length:--border-width) outline-dashed outline-offset-1 outline-muted-foreground/40'
    : '';
}
