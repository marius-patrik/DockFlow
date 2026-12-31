import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { LayoutGrid, Settings } from '@/components/AnimatedIcon';
import { AccountMenu } from '@/components/AuthControls';
import { ActivityBarOmnibar } from '@/components/Omnibar';
import { PANEL_ICONS } from '@/components/panel-icons';
import { clampDockDelay } from '@/lib/dock-rail/clamp-dock-delay';
import { magnificationScaleAt } from '@/lib/dock-rail/magnification-scale-at';
import { partitionRailOverflow } from '@/lib/dock-rail/partition-rail-overflow';
import { resolveRailOverflow } from '@/lib/dock-rail/resolve-rail-overflow';
import { resolveDockRecents } from '@/lib/dock-recents/resolve-dock-recents';
import { resolveDockSeparatorPlacement } from '@/lib/dock-recents/resolve-dock-separator-placement';
import { resolveDockSeparators } from '@/lib/dock-recents/resolve-dock-separators';
import { taskbarLabelsVisible } from '@/lib/dock-recents/taskbar-labels-visible';
import { openPanel, PANEL_IDS, type PanelId } from '@/lib/layout';
import { useReducedMotion } from '@/lib/motion-preference';
import {
  isPinnedActivityBarSide,
  isPinnedDockAlign,
  isPinnedDockPosition,
  type PinnedDockAlign,
  type PinnedDockPosition,
} from '@/lib/pinned-placement';
import { useSetting } from '@/lib/settings';
import {
  computedPx,
  ExtraButton,
  PinnedAppButton,
  RailOverflowMenu,
  useAxisExtent,
  useEditOutline,
  usePinnedApps,
  usePinnedContextActions,
  usePinnedDragReorder,
  usePinnedPlacement,
} from './part-01';

function DockSeparator({ horizontal }: { horizontal: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="shrink-0 self-center bg-(--dock-border)"
      style={horizontal ? { width: 1, height: '60%' } : { height: 1, width: '60%' }}
    />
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
      <ActivityBarOmnibar
        orientation="vertical"
        controlSize={buttonSize}
        iconSize={compact ? 16 : 20}
      />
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
            <AccountMenu variant="activity" railSide={side} />
          </div>
          <ExtraButton
            label="Preferences"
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

export function useDockSettings() {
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
export function dockGeometry(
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
      data-dock-offset={offset}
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
            label="Preferences"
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
      {/* Command (start) button left of the omnibar (2026-12-28). */}
      {startButton ? (
        <ExtraButton
          label="Apps / command palette"
          tooltipSide={position === 'top' ? 'bottom' : 'top'}
          buttonSize={buttonSize}
          className="activitybar-start-button"
          onClick={() => window.dispatchEvent(new Event('dockflow:open-palette'))}
        >
          <LayoutGrid size={compact ? 16 : 20} animateOnHover />
        </ExtraButton>
      ) : null}
      <ActivityBarOmnibar controlSize={buttonSize} />
      <div
        ref={(element) => {
          rail.ref.current = element;
        }}
        // Rail overflow clips/scrolls on the rail itself, never the bar:
        // the bar also hosts the omnibar, whose suggestions dropdown
        // opens out of the bar (up from the bottom bar) at menu-layer
        // z-50 and must not be clipped by the rail's overflow mode.
        className={`flex min-w-0 flex-1 items-center ${
          railOverflow === 'scroll'
            ? 'overflow-x-auto overflow-y-hidden'
            : railOverflow === 'menu'
              ? 'overflow-hidden'
              : ''
        }`}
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
        <AccountMenu variant="activity" railSide={position} />
      </div>
      <ExtraButton
        label="Preferences"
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
