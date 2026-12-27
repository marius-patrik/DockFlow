import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, PinOff } from 'lucide-react';
import { type CSSProperties, useRef, useState } from 'react';
import { LayoutGrid, Search, Settings } from '@/components/AnimatedIcon';
import { AccountMenu } from '@/components/AuthControls';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { useSession } from '@/lib/auth-client';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { openPanel, PANEL_IDS, type PanelId, panelTitle, prefetchPanel } from '@/lib/layout';
import {
  isPinnedActivityBarSide,
  isPinnedDockPosition,
  isPinnedPlacement,
  PINNED_PLACEMENTS,
  type PinnedDockPosition,
  type PinnedPlacement,
} from '@/lib/pinned-placement';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * Pinned apps surfaces (general.pinnedPlacement):
 * - sidebar: the pinned-list shell element (shell-elements.tsx)
 * - activity-bar: VS Code-style vertical icon bar on either edge,
 *   independent of the main sidebar's side
 * - dock-floating: macOS-style floating dock (bottom/left/right,
 *   optional magnification)
 * - dock-edge: Windows taskbar-style edge dock (bottom/left/right)
 *
 * Every surface shares this file's button, badges, drag-reorder and
 * context actions, and marks the active app with
 * data-highlight-active so appearance.highlightStyle applies.
 */

export function usePinnedPlacement(): PinnedPlacement {
  const value = useSetting<string>('general.pinnedPlacement');
  return isPinnedPlacement(value) ? value : 'sidebar';
}

function usePinnedApps() {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const changedCount = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;
  const pinned = pinnedPanels.filter((id): id is PanelId =>
    (PANEL_IDS as readonly string[]).includes(id),
  );
  return { activePanelId, panelIds, pinnedPanels, pinned, changedCount };
}

export function setPinnedPanels(next: string[]) {
  updateSettingsValues({ 'general.pinnedPanels': next });
}

/** Context actions for every pinned app, whichever surface renders it. */
export function usePinnedContextActions() {
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const placement = usePinnedPlacement();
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
  label?: boolean;
  scale?: number;
  transformOrigin?: string;
  dragging?: boolean;
  dragProps: ReturnType<ReturnType<typeof usePinnedDragReorder>['propsFor']>;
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
  scale = 1,
  transformOrigin,
  dragging,
  dragProps,
}: PinnedAppButtonProps) {
  const Icon = PANEL_ICONS[id];
  return (
    <Tip content={panelTitle(id)} side={tooltipSide}>
      <button
        type="button"
        {...ctxAttrs('pinned-app', { 'panel-id': id, label: panelTitle(id) })}
        {...dragProps}
        data-highlight-active={active || undefined}
        aria-label={panelTitle(id)}
        aria-current={active || undefined}
        onClick={() => openPanel(id)}
        onMouseEnter={() => prefetchPanel(id)}
        onFocus={() => prefetchPanel(id)}
        className={`relative flex shrink-0 items-center justify-center gap-1.5 rounded-(--radius) text-shell-foreground transition-[background-color,color,transform] duration-100 hover:bg-accent hover:text-accent-foreground ${
          label ? 'px-2' : ''
        } ${dragging ? 'opacity-40' : ''}`}
        style={
          {
            width: label ? undefined : buttonSize,
            height: buttonSize,
            minWidth: buttonSize,
            transform: scale !== 1 ? `scale(${scale})` : undefined,
            transformOrigin,
          } as CSSProperties
        }
      >
        <Icon size={iconSize} animateOnHover />
        {label ? <span className="text-xs whitespace-nowrap">{panelTitle(id)}</span> : null}
        {badge > 0 ? (
          <span
            data-activity-badge=""
            className="absolute top-1.5 right-1 rounded-full bg-primary px-1 text-[9px] leading-3.5 text-primary-foreground"
          >
            {badge}
          </span>
        ) : open ? (
          <span className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-primary" />
        ) : null}
      </button>
    </Tip>
  );
}

function ExtraButton({
  label,
  tooltipSide,
  buttonSize,
  onClick,
  children,
}: {
  label: string;
  tooltipSide: 'top' | 'right' | 'bottom' | 'left';
  buttonSize: number | string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tip content={label} side={tooltipSide}>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        style={{ width: buttonSize, height: buttonSize }}
      >
        {children}
      </button>
    </Tip>
  );
}

/**
 * Vertical surfaces span the shell row; with inset titlebar/statusbar
 * the bars live inside the inset column, so pad by their heights to
 * keep icons out of the menu/status rows (full-width bars already
 * bound the row, giving a zero difference).
 */
const verticalSurfacePadding: CSSProperties = {
  paddingTop:
    'var(--activitybar-padding-top, calc(var(--titlebar-height-px) - var(--shell-sidebar-top, 0px) + var(--shell-spacing)))',
  paddingBottom:
    'var(--activitybar-padding-bottom, calc(var(--statusbar-height-px) - var(--shell-sidebar-bottom, 0px) + var(--shell-spacing)))',
};

function useEditOutline() {
  const editMode = useAppStore((state) => state.shellEditMode);
  return editMode ? 'outline-1 outline-dashed outline-offset-1 outline-muted-foreground/40' : '';
}

/** VS Code-style activity bar. Rendered in the shell row at its edge.
 * Geometry/colours come from --activitybar-* theme vars (defaults:
 * 44px bar, 40px buttons, 20px icons; VS Code profile pins 48/48/24,
 * zero gap, dimmed inactive icons, white active edge border). Account
 * and settings sit at the bottom, like VS Code. */
export function PinnedActivityBar() {
  const sideSetting = useSetting<string>('general.pinnedActivityBarSide');
  const side = isPinnedActivityBarSide(sideSetting) ? sideSetting : 'left';
  const { activePanelId, panelIds, pinnedPanels, pinned, changedCount } = usePinnedApps();
  const drag = usePinnedDragReorder(pinnedPanels);
  const outline = useEditOutline();
  const SettingsIcon = PANEL_ICONS.settings;
  return (
    <nav
      aria-label="Pinned apps"
      data-pinned-surface="activity-bar"
      data-side={side}
      data-shell-element="pinned-list"
      className={`flex shrink-0 flex-col items-center bg-(--activitybar-background) text-(--activitybar-foreground) ${outline}`}
      style={{
        ...verticalSurfacePadding,
        width: 'var(--activitybar-width)',
        gap: 'var(--activitybar-gap)',
        paddingLeft:
          side === 'left'
            ? 'calc((var(--activitybar-width) - var(--activitybar-button-size)) / 2)'
            : 0,
        paddingRight:
          side === 'right'
            ? 'calc((var(--activitybar-width) - var(--activitybar-button-size)) / 2)'
            : 0,
      }}
    >
      {pinned.map((id) => (
        <PinnedAppButton
          key={id}
          id={id}
          active={activePanelId === id}
          open={panelIds.includes(id)}
          badge={id === 'git' ? changedCount : 0}
          iconSize={24}
          buttonSize="var(--activitybar-button-size)"
          tooltipSide={side === 'left' ? 'right' : 'left'}
          dragging={drag.dragId === id}
          dragProps={drag.propsFor(id)}
        />
      ))}
      <div className="flex-1" />
      <div className="flex shrink-0 items-center justify-center [&_button]:size-(--activitybar-button-size) [&_svg]:size-(--activitybar-icon-size)">
        <AccountMenu variant="activity" />
      </div>
      <ExtraButton
        label="Settings"
        tooltipSide={side === 'left' ? 'right' : 'left'}
        buttonSize="var(--activitybar-button-size)"
        onClick={() => openPanel('settings')}
      >
        <SettingsIcon size={24} />
      </ExtraButton>
    </nav>
  );
}

function useDockSettings() {
  const positionSetting = useSetting<string>('general.pinnedDockPosition');
  const sizeSetting = useSetting<number>('general.pinnedDockSize');
  const magnification = useSetting<boolean>('general.pinnedDockMagnification');
  const labels = useSetting<boolean>('general.pinnedDockLabels');
  return {
    position: (isPinnedDockPosition(positionSetting)
      ? positionSetting
      : 'bottom') as PinnedDockPosition,
    size: typeof sizeSetting === 'number' ? Math.min(64, Math.max(28, sizeSetting)) : 44,
    magnification: magnification !== false,
    labels: labels === true,
  };
}

/** macOS-style floating dock overlay. */
export function PinnedFloatingDock() {
  const { position, size, magnification } = useDockSettings();
  const { activePanelId, panelIds, pinnedPanels, pinned, changedCount } = usePinnedApps();
  const drag = usePinnedDragReorder(pinnedPanels);
  const outline = useEditOutline();
  const [scales, setScales] = useState<Record<string, number>>({});
  const horizontal = position === 'bottom';

  const onMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    if (!magnification) return;
    const next: Record<string, number> = {};
    for (const child of event.currentTarget.querySelectorAll<HTMLElement>('[data-ctx-panel-id]')) {
      const rect = child.getBoundingClientRect();
      const centre = horizontal ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
      const distance = Math.abs((horizontal ? event.clientX : event.clientY) - centre);
      const falloff = Math.max(0, 1 - distance / (size * 2.2));
      next[child.dataset.ctxPanelId ?? ''] = 1 + falloff * 0.55;
    }
    setScales(next);
  };

  const positionClass =
    position === 'bottom'
      ? 'bottom-[calc(var(--statusbar-height-px)+var(--main-gap))] left-1/2 -translate-x-1/2 flex-row'
      : position === 'left'
        ? 'top-1/2 left-[calc(var(--main-gap)/2)] -translate-y-1/2 flex-col'
        : 'top-1/2 right-[calc(var(--main-gap)/2)] -translate-y-1/2 flex-col';
  const tooltipSide = position === 'bottom' ? 'top' : position === 'left' ? 'right' : 'left';
  const origin =
    position === 'bottom' ? 'bottom center' : position === 'left' ? 'left center' : 'right center';

  return (
    <nav
      aria-label="Pinned apps dock"
      data-pinned-surface="dock-floating"
      data-shell-element="pinned-list"
      onMouseMove={onMouseMove}
      onMouseLeave={() => setScales({})}
      className={`fixed z-40 flex items-end gap-(--shell-spacing) rounded-2xl border border-border bg-popover/80 p-(--shell-spacing) text-popover-foreground shadow-xl backdrop-blur-md ${positionClass} ${outline}`}
    >
      {pinned.map((id) => (
        <PinnedAppButton
          key={id}
          id={id}
          active={activePanelId === id}
          open={panelIds.includes(id)}
          badge={id === 'git' ? changedCount : 0}
          iconSize={Math.round(size * 0.55)}
          buttonSize={size}
          tooltipSide={tooltipSide}
          scale={scales[id] ?? 1}
          transformOrigin={origin}
          dragging={drag.dragId === id}
          dragProps={drag.propsFor(id)}
        />
      ))}
      <div
        className={`shrink-0 bg-border ${horizontal ? 'mx-0.5 h-8 w-px self-center' : 'my-0.5 h-px w-8 self-center'}`}
      />
      <ExtraButton
        label="Settings"
        tooltipSide={tooltipSide}
        buttonSize={size}
        onClick={() => openPanel('settings')}
      >
        <Settings size={Math.round(size * 0.55)} animateOnHover />
      </ExtraButton>
    </nav>
  );
}

/** Windows taskbar-style edge dock. Bottom renders full-width in flow;
 * left/right render in the shell row at their edge. */
export function PinnedEdgeDock() {
  const { position, size, labels } = useDockSettings();
  const { activePanelId, panelIds, pinnedPanels, pinned, changedCount } = usePinnedApps();
  const drag = usePinnedDragReorder(pinnedPanels);
  const outline = useEditOutline();
  const horizontal = position === 'bottom';
  const tooltipSide = position === 'bottom' ? 'top' : position === 'left' ? 'right' : 'left';
  const buttonSize = Math.max(36, size - 6);
  return (
    <nav
      aria-label="Pinned apps taskbar"
      data-pinned-surface="dock-edge"
      data-shell-element="pinned-list"
      className={`flex shrink-0 items-center gap-(--shell-spacing) bg-(--shell-background) ${
        horizontal ? 'w-full flex-row justify-center' : 'flex-col'
      } ${outline}`}
      style={
        horizontal
          ? {
              paddingInline: 'var(--shell-spacing)',
              paddingTop: 0,
              paddingBottom: 'var(--shell-spacing)',
            }
          : {
              ...verticalSurfacePadding,
              width: `calc(${buttonSize}px + var(--shell-spacing))`,
              paddingLeft: position === 'left' ? 'var(--shell-spacing)' : 0,
              paddingRight: position === 'right' ? 'var(--shell-spacing)' : 0,
            }
      }
    >
      <ExtraButton
        label="Search / command palette"
        tooltipSide={tooltipSide}
        buttonSize={buttonSize}
        onClick={() => window.dispatchEvent(new Event('dockflow:open-palette'))}
      >
        {horizontal ? <LayoutGrid size={20} animateOnHover /> : <Search size={20} animateOnHover />}
      </ExtraButton>
      {pinned.map((id) => (
        <PinnedAppButton
          key={id}
          id={id}
          active={activePanelId === id}
          open={panelIds.includes(id)}
          badge={id === 'git' ? changedCount : 0}
          iconSize={20}
          buttonSize={buttonSize}
          tooltipSide={tooltipSide}
          label={labels && horizontal}
          dragging={drag.dragId === id}
          dragProps={drag.propsFor(id)}
        />
      ))}
      <ExtraButton
        label="Settings"
        tooltipSide={tooltipSide}
        buttonSize={buttonSize}
        onClick={() => openPanel('settings')}
      >
        <Settings size={20} animateOnHover />
      </ExtraButton>
    </nav>
  );
}

/**
 * Always-mounted pinned surface host: registers context actions for
 * every placement, renders the floating dock (overlay) and the bottom
 * edge dock (in flow, placed by App between the shell row and the
 * status bar). Activity bar / vertical edge dock render in the shell
 * row from App so they take layout space at their edge.
 */
/**
 * Horizontal activity bar (VS Code workbench.activityBar.location:
 * top/bottom). Same buttons/colours as the side bar, in a row;
 * account + settings at the trailing end. Button size follows
 * --activitybar-button-size capped by the row height var.
 */
export function PinnedActivityBarHorizontal({ position }: { position: 'top' | 'bottom' }) {
  const { activePanelId, panelIds, pinnedPanels, pinned, changedCount } = usePinnedApps();
  const drag = usePinnedDragReorder(pinnedPanels);
  const outline = useEditOutline();
  const SettingsIcon = PANEL_ICONS.settings;
  return (
    <nav
      aria-label="Pinned apps"
      data-pinned-surface="activity-bar-horizontal"
      data-side={position}
      data-shell-element="pinned-list"
      className={`flex shrink-0 items-center bg-(--activitybar-background) text-(--activitybar-foreground) ${outline}`}
      style={{
        height: 'var(--activitybar-horizontal-height, 35px)',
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
      {pinned.map((id) => (
        <PinnedAppButton
          key={id}
          id={id}
          active={activePanelId === id}
          open={panelIds.includes(id)}
          badge={id === 'git' ? changedCount : 0}
          iconSize={20}
          buttonSize="min(var(--activitybar-button-size), var(--activitybar-horizontal-height, 35px))"
          tooltipSide={position === 'top' ? 'bottom' : 'top'}
          dragging={drag.dragId === id}
          dragProps={drag.propsFor(id)}
        />
      ))}
      <div className="flex-1" />
      <div className="flex shrink-0 items-center justify-center [&_button]:size-[min(var(--activitybar-button-size),var(--activitybar-horizontal-height,35px))]">
        <AccountMenu variant="activity" />
      </div>
      <ExtraButton
        label="Settings"
        tooltipSide={position === 'top' ? 'bottom' : 'top'}
        buttonSize="min(var(--activitybar-button-size), var(--activitybar-horizontal-height, 35px))"
        onClick={() => openPanel('settings')}
      >
        <SettingsIcon size={20} />
      </ExtraButton>
    </nav>
  );
}

export function PinnedAppsHost({ position = 'bottom' }: { position?: 'top' | 'bottom' }) {
  usePinnedContextActions();
  const placement = usePinnedPlacement();
  const { position: dockPosition } = useDockSettings();
  if (position === 'top') {
    return placement === 'activity-bar-top' ? <PinnedActivityBarHorizontal position="top" /> : null;
  }
  if (placement === 'activity-bar-bottom') return <PinnedActivityBarHorizontal position="bottom" />;
  if (placement === 'dock-floating') return <PinnedFloatingDock />;
  if (placement === 'dock-edge' && dockPosition === 'bottom') return <PinnedEdgeDock />;
  return null;
}
