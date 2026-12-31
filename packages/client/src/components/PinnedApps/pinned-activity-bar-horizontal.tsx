import { useEffect, useRef, useState } from 'react';
import { LayoutGrid } from '@/components/AnimatedIcon';
import { AccountMenu } from '@/components/AuthControls';
import { ActivityBarOmnibar } from '@/components/activity-bar-omnibar';
import { PANEL_ICONS } from '@/components/panel-icons';
import { partitionRailOverflow } from '@/lib/dock-rail/partition-rail-overflow';
import { resolveRailOverflow } from '@/lib/dock-rail/resolve-rail-overflow';
import { resolveDockRecents } from '@/lib/dock-recents/resolve-dock-recents';
import { resolveDockSeparators } from '@/lib/dock-recents/resolve-dock-separators';
import { taskbarLabelsVisible } from '@/lib/dock-recents/taskbar-labels-visible';
import { openPanel, PANEL_IDS, type PanelId } from '@/lib/layout';
import { useSetting } from '@/lib/use-setting';
import { computedPx } from './computed-px';
import { DockSeparator } from './dock-separator';
import { ExtraButton } from './extra-button';
import { PinnedAppButton } from './pinned-app-button';
import { RailOverflowMenu } from './rail-overflow-menu';
import { useAxisExtent } from './use-axis-extent';
import { useDockSettings } from './use-dock-settings';
import { useEditOutline } from './use-edit-outline';
import { usePinnedApps } from './use-pinned-apps';
import { usePinnedDragReorder } from './use-pinned-drag-reorder';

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
