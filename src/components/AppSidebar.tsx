import { useQuery } from '@tanstack/react-query';
import { GitBranch } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { siApple, siGithub, siGoogle } from 'simple-icons';
import { AuthControls } from '@/components/AuthControls';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
  SidebarSeparator,
} from '@/components/ui/sidebar';
import { useSession } from '@/lib/auth-client';
import { BrandIcon } from '@/lib/file-icons';
import { openPanel, PANEL_IDS, panelTitle } from '@/lib/layout';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

const serviceIcons = { github: siGithub, google: siGoogle, apple: siApple } as const;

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

  const integrations = useQuery({
    ...trpc.integrations.status.queryOptions(),
    enabled: Boolean(session),
  });

  return (
    <Sidebar collapsible="icon">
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

        {session && gitStatus.data ? (
          <>
            <SidebarSeparator />
            <SidebarGroup>
              <SidebarGroupLabel>{t('git')}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      tooltip={gitStatus.data.branch}
                      onClick={() => openPanel('git')}
                    >
                      <GitBranch />
                      <span className="truncate">{gitStatus.data.branch}</span>
                    </SidebarMenuButton>
                    {changedCount > 0 ? <SidebarMenuBadge>{changedCount}</SidebarMenuBadge> : null}
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        ) : null}

        {session ? (
          <>
            <SidebarSeparator />
            <SidebarGroup>
              <SidebarGroupLabel>{t('services')}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {integrations.data && integrations.data.length > 0 ? (
                    integrations.data.map((account) => {
                      const icon = serviceIcons[account.providerId as keyof typeof serviceIcons];
                      return (
                        <SidebarMenuItem key={`${account.providerId}-${account.accountId}`}>
                          <SidebarMenuButton
                            tooltip={account.providerId}
                            onClick={() =>
                              account.providerId === 'github'
                                ? openPanel('github')
                                : openPanel('data')
                            }
                          >
                            {icon ? <BrandIcon icon={icon} /> : <GitBranch />}
                            <span className="capitalize">{account.providerId}</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })
                  ) : (
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        tooltip="No services linked"
                        onClick={() => openPanel('data')}
                      >
                        <BrandIcon icon={siGithub} />
                        <span className="text-muted-foreground">None linked yet</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        ) : null}
      </SidebarContent>

      <SidebarFooter>
        {session ? (
          <div className="flex items-center gap-2 px-2 py-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
            <Avatar className="size-7 shrink-0">
              <AvatarFallback className="text-[10px]">
                {session.user.name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
              <span className="block truncate text-sm font-medium">{session.user.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {session.user.email}
              </span>
            </span>
          </div>
        ) : null}
        <div className="px-2 group-data-[collapsible=icon]:hidden">
          <AuthControls />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
