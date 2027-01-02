import { useQuery } from '@tanstack/react-query';
import { ActivityBarOmnibar } from '@/components/activity-bar-omnibar';
import { usePinnedDragReorder, usePinnedPlacement } from '@/components/PinnedApps';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useSession } from '@/lib/auth-client';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { openPanel, PANEL_IDS, type PanelId, panelTitle } from '@/lib/layout';
import { resolveShellBars, shellBarOrientation } from '@/lib/shell-layout';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import type { ShellElementProps } from './part-01';

export function PinnedListElement({ region }: ShellElementProps) {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const shellLayout = useAppStore((state) => state.shellLayout);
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
  const placement = usePinnedPlacement();
  const editMode = useAppStore((state) => state.shellEditMode);
  const drag = usePinnedDragReorder(pinnedPanels);
  // Context actions are registered once by the always-mounted pinned
  // surface in App (PinnedApps.tsx), whichever placement is active.
  // A non-sidebar placement owns the pinned apps; this element only
  // shows a placeholder in shell-layout edit mode so it stays findable.
  if (placement !== 'sidebar') {
    return editMode ? (
      <p className="px-(--tab-spacing) py-1 text-xs text-muted-foreground">
        Pinned apps: {placement} (Settings → Pinned apps placement)
      </p>
    ) : null;
  }

  if (region !== 'sidebar') {
    // Inside a vertical bar (activity bar, user side bar) the pinned
    // apps stack as a rail; in a horizontal bar they form a row.
    const bar = resolveShellBars(shellLayout).find((entry) => entry.id === region);
    const vertical = bar ? shellBarOrientation(bar.placement) === 'vertical' : false;
    return (
      <div className={`flex items-center gap-(--shell-spacing) ${vertical ? 'flex-col' : ''}`}>
        {pinned.map((id) => {
          const Icon = PANEL_ICONS[id];
          return (
            <Tip key={id} content={panelTitle(id)}>
              <Button
                {...ctxAttrs('pinned-app', { 'panel-id': id, label: panelTitle(id) })}
                {...drag.propsFor(id)}
                variant="ghost"
                size="icon-sm"
                data-highlight-active={activePanelId === id || undefined}
                className="relative"
                aria-label={panelTitle(id)}
                onClick={() => openPanel(id)}
              >
                <Icon className="size-4" animateOnHover />
                {id === 'git' && changedCount > 0 ? (
                  <span className="absolute -top-0.5 -end-0.5 rounded-full bg-primary px-1 text-micro leading-badge-compact text-primary-foreground">
                    {changedCount}
                  </span>
                ) : panelIds.includes(id) ? (
                  <span className="absolute end-0.5 bottom-0.5 size-1.5 rounded-full bg-primary" />
                ) : null}
              </Button>
            </Tip>
          );
        })}
      </div>
    );
  }

  return (
    <SidebarGroup className="w-full min-w-0 shrink-0 p-0">
      <SidebarGroupContent>
        {/* Omnibar in the activity bar: with the sidebar placement the
            pinned surface is this list, so the field sits above it. */}
        <ActivityBarOmnibar inSidebar />
        <SidebarMenu data-panel-menu="" style={{ gap: 'var(--panel-menu-row-gap)' }}>
          {pinned.map((id) => {
            const Icon = PANEL_ICONS[id];
            const active = activePanelId === id;
            const open = panelIds.includes(id);
            return (
              <SidebarMenuItem key={id}>
                <SidebarMenuButton
                  {...ctxAttrs('pinned-app', {
                    'panel-id': id,
                    label: panelTitle(id),
                  })}
                  {...drag.propsFor(id)}
                  data-panel-menu-row={id}
                  data-highlight-active={active || undefined}
                  className="relative min-w-0 gap-2.5 overflow-hidden font-normal transition-colors group-data-[collapsible=icon]:justify-center"
                  style={{
                    height: 'var(--panel-menu-row-height)',
                    borderRadius: 'var(--panel-menu-row-radius)',
                    paddingInline: 'var(--panel-menu-row-padding-x)',
                    fontSize: 'var(--panel-menu-font-size)',
                    background: active ? 'var(--panel-menu-active-background)' : undefined,
                    color: active ? 'var(--panel-menu-active-foreground)' : undefined,
                    fontWeight: active ? 550 : undefined,
                  }}
                  tooltip={panelTitle(id)}
                  isActive={active}
                  aria-current={active || undefined}
                  onClick={() => openPanel(id)}
                  onMouseEnter={(event) => {
                    if (!active)
                      event.currentTarget.style.background = 'var(--panel-menu-hover-background)';
                  }}
                  onMouseLeave={(event) => {
                    if (!active) event.currentTarget.style.background = '';
                  }}
                >
                  <span
                    aria-hidden
                    className={`flex shrink-0 items-center justify-center ${
                      active ? '' : 'text-muted-foreground'
                    }`}
                    style={{
                      width: 'var(--icon-size)',
                      height: 'var(--icon-size)',
                    }}
                  >
                    <Icon className="size-4" animateOnHover />
                  </span>
                  {active ? (
                    <span
                      aria-hidden
                      data-panel-menu-indicator=""
                      className="absolute top-1/2 start-0 -translate-y-1/2 rounded-full group-data-[collapsible=icon]:hidden"
                      style={{
                        width: '3px',
                        height: '55%',
                        background: 'var(--panel-menu-active-indicator)',
                      }}
                    />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{panelTitle(id)}</span>
                  {id === 'git' && changedCount > 0 ? (
                    <span
                      data-panel-menu-badge=""
                      className="shrink-0 rounded-full px-1.5 text-mini leading-caption font-medium tabular-nums group-data-[collapsible=icon]:hidden"
                      style={{
                        background: 'var(--panel-menu-badge-background)',
                        color: 'var(--panel-menu-badge-foreground)',
                      }}
                    >
                      {changedCount}
                    </span>
                  ) : open && !active ? (
                    <span
                      aria-hidden
                      data-panel-menu-open-dot=""
                      className="size-1.5 shrink-0 rounded-full bg-muted-foreground/60 group-data-[collapsible=icon]:hidden"
                    />
                  ) : null}
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
          {pinned.length === 0 ? (
            <p className="px-(--tab-spacing) py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              Nothing pinned — pin panels in Settings.
            </p>
          ) : null}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
