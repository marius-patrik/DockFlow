import { useQuery } from '@tanstack/react-query';
import { PinOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AccountMenu } from '@/components/AuthControls';
import { FileTree } from '@/components/FileTree';
import { SidebarOmnibar } from '@/components/Omnibar';
import { PANEL_ICONS } from '@/components/panel-icons';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar';
import { useSession } from '@/lib/auth-client';
import { useKeyCommand } from '@/lib/keybindings';
import { openPanel, PANEL_IDS, type PanelId, panelTitle } from '@/lib/layout';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

export function AppSidebar() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const { toggleSidebar, state: sidebarState, setOpen } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const omnibarLocation = useAppStore((state) => state.omnibarLocation);
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  const titlebarPlacement = useSetting<string>('appearance.titlebarPlacement');
  const statusbarPlacement = useSetting<string>('appearance.statusbarPlacement');

  useKeyCommand({
    id: 'view.toggle-sidebar',
    label: 'Toggle sidebar',
    category: 'View',
    defaultBinding: 'mod+b',
    handler: toggleSidebar,
  });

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

  const setPinned = (next: string[]) => updateSettingsValues({ 'general.pinnedPanels': next });

  // Clicking empty space in the collapsed (icon) sidebar expands it.
  const expandOnEmptyClick = (event: React.MouseEvent) => {
    if (sidebarState !== 'collapsed') return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, [role="menuitem"], [data-slot="sidebar-rail"]')) return;
    setOpen(true);
  };

  return (
    <Sidebar
      collapsible="icon"
      side={sidebarPosition === 'right' ? 'right' : 'left'}
      className="inset-y-auto h-auto"
      style={{
        // Sidebar sits strictly between the full-width bars (never under
        // the titlebar); inset bars let it span the full height instead.
        top: titlebarPlacement === 'inset' ? 0 : 'var(--titlebar-height)',
        bottom: statusbarPlacement === 'inset' ? 0 : 'var(--statusbar-height)',
        height: `calc(100dvh - ${titlebarPlacement === 'inset' ? '0px' : 'var(--titlebar-height)'} - ${statusbarPlacement === 'inset' ? '0px' : 'var(--statusbar-height)'})`,
      }}
    >
      {/* Search row only when the omnibar lives in the sidebar; otherwise
          Pinned sits directly under the titlebar with no empty gap. */}
      {omnibarLocation === 'sidebar' ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: empty-space expand affordance; keyboard uses Cmd+B / trigger
        // biome-ignore lint/a11y/useKeyWithClickEvents: same as above
        <div
          className="flex shrink-0 items-center border-b border-sidebar-border px-1 pt-1 pb-1 group-data-[collapsible=icon]:cursor-e-resize group-data-[collapsible=icon]:px-2"
          onClick={expandOnEmptyClick}
        >
          <div className="min-w-0 flex-1">
            <SidebarOmnibar />
          </div>
        </div>
      ) : null}
      <SidebarContent
        className="min-h-0 flex-1 gap-0 overflow-hidden group-data-[collapsible=icon]:cursor-e-resize"
        onClick={expandOnEmptyClick}
      >
        <SidebarGroup className="shrink-0 p-1 pt-1 pb-0 group-data-[collapsible=icon]:px-2">
          <SidebarGroupLabel className="h-6 px-1.5 group-data-[collapsible=icon]:-mt-6">
            {t('pinned')}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {pinned.map((id) => {
                const Icon = PANEL_ICONS[id];
                return (
                  <SidebarMenuItem key={id}>
                    <ContextMenu>
                      <ContextMenuTrigger
                        render={
                          <SidebarMenuButton
                            className="h-7"
                            tooltip={panelTitle(id)}
                            isActive={activePanelId === id}
                            onClick={() => openPanel(id)}
                          >
                            <Icon size={16} animateOnHover />
                            <span>{panelTitle(id)}</span>
                          </SidebarMenuButton>
                        }
                      />
                      <ContextMenuContent>
                        <ContextMenuItem onClick={() => openPanel(id)}>Open</ContextMenuItem>
                        <ContextMenuItem
                          onClick={() => setPinned(pinnedPanels.filter((entry) => entry !== id))}
                        >
                          <PinOff /> Unpin from sidebar
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                    {id === 'git' && changedCount > 0 ? (
                      <SidebarMenuBadge>{changedCount}</SidebarMenuBadge>
                    ) : panelIds.includes(id) ? (
                      <SidebarMenuBadge>•</SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
              {pinned.length === 0 ? (
                <p className="px-1.5 py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                  Nothing pinned — pin panels in Settings.
                </p>
              ) : null}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {/* File tree below the pinned buttons; hidden in icon-collapsed mode. */}
        <SidebarGroup className="min-h-0 flex-1 p-1 pt-1 group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel className="h-6 px-1.5">{t('files')}</SidebarGroupLabel>
          <SidebarGroupContent className="min-h-0 flex-1">
            <FileTree compact />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="mt-auto shrink-0 p-1 group-data-[collapsible=icon]:px-2">
        <AccountMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
