import { AccountMenu } from '@/components/AuthControls';
import { ActivityBarOmnibar } from '@/components/activity-bar-omnibar';
import { PANEL_ICONS } from '@/components/panel-icons';
import { partitionRailOverflow } from '@/lib/dock-rail/partition-rail-overflow';
import { resolveRailOverflow } from '@/lib/dock-rail/resolve-rail-overflow';
import { isPinnedActivityBarSide } from '@/lib/is-pinned-activity-bar-side';
import { openPanel, type PanelId } from '@/lib/layout';
import { useSetting } from '@/lib/use-setting';
import { computedPx } from './computed-px';
import { ExtraButton } from './extra-button';
import { PinnedAppButton } from './pinned-app-button';
import { RailOverflowMenu } from './rail-overflow-menu';
import { useAxisExtent } from './use-axis-extent';
import { useEditOutline } from './use-edit-outline';
import { usePinnedApps } from './use-pinned-apps';
import { usePinnedDragReorder } from './use-pinned-drag-reorder';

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
