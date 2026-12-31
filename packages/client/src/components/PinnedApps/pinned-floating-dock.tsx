import { useEffect, useRef, useState } from 'react';
import { Settings } from '@/components/AnimatedIcon';
import { magnificationScaleAt } from '@/lib/dock-rail/magnification-scale-at';
import { partitionRailOverflow } from '@/lib/dock-rail/partition-rail-overflow';
import { resolveDockRecents } from '@/lib/dock-recents/resolve-dock-recents';
import { resolveDockSeparators } from '@/lib/dock-recents/resolve-dock-separators';
import { openPanel, PANEL_IDS, type PanelId } from '@/lib/layout';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { dockGeometry } from './dock-geometry';
import { DockSeparator } from './dock-separator';
import { ExtraButton } from './extra-button';
import { PinnedAppButton } from './pinned-app-button';
import { RailOverflowMenu } from './rail-overflow-menu';
import { useDockSettings } from './use-dock-settings';
import { useEditOutline } from './use-edit-outline';
import { usePinnedApps } from './use-pinned-apps';
import { usePinnedDragReorder } from './use-pinned-drag-reorder';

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
