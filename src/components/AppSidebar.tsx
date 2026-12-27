import { useQuery } from '@tanstack/react-query';
import { GitBranch } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AccountMenu } from '@/components/AuthControls';
import { SidebarOmnibar } from '@/components/Omnibar';
import { PANEL_ICONS } from '@/components/panel-icons';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar';
import { useSession } from '@/lib/auth-client';
import { openPanel, PANEL_IDS, panelTitle } from '@/lib/layout';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

export function AppSidebar() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);

  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const changedCount = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;

  return (
    <Sidebar collapsible="icon" className="inset-y-auto top-9 bottom-0 h-auto">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip={t('title')} onClick={() => openPanel('overview')}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <GitBranch className="size-4" />
              </span>
              <span className="grid text-left leading-tight">
                <span className="truncate font-semibold">{t('title')}</span>
                <span className="truncate text-xs text-muted-foreground">{t('subtitle')}</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="pb-0">
          <SidebarGroupContent>
            <SidebarOmnibar />
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>{t('panels')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {PANEL_IDS.map((id) => {
                const Icon = PANEL_ICONS[id];
                return (
                  <SidebarMenuItem key={id}>
                    <SidebarMenuButton
                      tooltip={panelTitle(id)}
                      isActive={activePanelId === id}
                      onClick={() => openPanel(id)}
                    >
                      <Icon size={16} animateOnHover />
                      <span>{panelTitle(id)}</span>
                    </SidebarMenuButton>
                    {id === 'git' && changedCount > 0 ? (
                      <SidebarMenuBadge>{changedCount}</SidebarMenuBadge>
                    ) : panelIds.includes(id) ? (
                      <SidebarMenuBadge>•</SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <AccountMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
