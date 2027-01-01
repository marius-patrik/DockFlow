import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleUserRound, LogIn } from 'lucide-react';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronsUpDown, LayoutGrid, LogOut } from '@/components/AnimatedIcon';
import { AccountAppearanceItem } from '@/components/account-appearance-item';
import { AccountHostMenu } from '@/components/account-host-menu';
import { AccountLanguageMenu } from '@/components/account-language-menu';
import { AccountSettingsItem } from '@/components/account-settings-item';
import { applyProfilePatchWithUndo } from '@/components/profile-patch-undo';
import { SignedOutLanguageMenu } from '@/components/signed-out-language-menu';
import { SignedOutSettingsButton } from '@/components/signed-out-settings-button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { resolveAccountMenuPlacement } from '@/lib/account-menu/resolve-account-menu-placement';
import { linkSocial, signOut, useSession } from '@/lib/auth-client';
import { bindingLabel } from '@/lib/binding-label';
import { siGithub } from '@/lib/brand-icons';
import { clearClipboardHistory } from '@/lib/clipboard';
import { getSettingsValues } from '@/lib/get-settings-values';
import { requestSignOut } from '@/lib/session/request-sign-out';
import {
  allProfiles,
  ensureAllBuiltinProfiles,
  parseProfileState,
  profileActivationPatch,
} from '@/lib/theme-stack';
import { useTRPC } from '@/lib/trpc';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { useSetting } from '@/lib/use-setting';
import { useSyncState } from '@/lib/use-sync-state';
import { useAppStore } from '@/store/app-store';
import { GitHubConnectDialog, SessionsDialog, TwoFactorDialog } from './part-01';
import { ProviderIcon } from './provider-icon';
import { useAvailableProviders } from './use-available-providers';

/**
 * The one and only account control, in the sidebar footer.
 * Signed out: a Sign in button. Signed in: avatar/name/email menu with
 * provider linking and sign out.
 */
export function AccountMenu({
  variant = 'sidebar',
  region,
  railSide,
}: {
  variant?: 'sidebar' | 'bar' | 'activity' | undefined;
  /** Shell region the element sits in (bar variant placement). */
  region?: string | undefined;
  /** Edge the activity rail/dock sits on (activity variant). */
  railSide?: string | undefined;
}) {
  const { t } = useTranslation();
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const [githubDialogOpen, setGithubDialogOpen] = useState(false);
  const [twoFactorDialogOpen, setTwoFactorDialogOpen] = useState(false);
  const [sessionsDialogOpen, setSessionsDialogOpen] = useState(false);
  const syncState = useSyncState();
  const github = useQuery({
    ...trpc.githubAuth.me.queryOptions(),
    enabled: Boolean(session),
  });
  const availableProviders = useAvailableProviders();
  const queryClient = useQueryClient();
  const { isMobile } = useSidebar();
  const setAuthDialogOpen = useAppStore((state) => state.setAuthDialogOpen);
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  useKeybindingsVersion();
  const editLayoutShortcut = bindingLabel('view.edit-shell-layout');
  const profileState = parseProfileState(useSetting<unknown>('appearance.profileState'));
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');

  if (isPending) {
    if (variant !== 'sidebar') return <span className="px-2 text-xs text-muted-foreground">…</span>;
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton disabled aria-label="Loading account">
            <span className="text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              …
            </span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  if (!session) {
    if (variant === 'activity') {
      return (
        <Button
          variant="ghost"
          size="icon"
          className="[--square-button-size:var(--activitybar-button-size)]"
          aria-label="Sign in"
          onClick={() => setAuthDialogOpen(true)}
        >
          <CircleUserRound className="size-(--icon-size-lg)" />
        </Button>
      );
    }
    if (variant === 'bar') {
      return (
        <span className="flex items-center gap-1 [&_button]:w-auto">
          <SignedOutSettingsButton />
          <SignedOutLanguageMenu />
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5"
            aria-label="Edit shell layout"
            onClick={() => setShellEditMode(true)}
          >
            <LayoutGrid className="size-4" /> Edit layout
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5"
            onClick={() => setAuthDialogOpen(true)}
          >
            <LogIn className="size-4" /> Sign in
          </Button>
        </span>
      );
    }
    return (
      <SidebarMenu className="gap-0.5">
        <SidebarMenuItem>
          <SignedOutSettingsButton />
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SignedOutLanguageMenu />
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton
            size="sm"
            tooltip={`Edit shell layout${editLayoutShortcut ? ` (${editLayoutShortcut})` : ''}`}
            onClick={() => setShellEditMode(true)}
          >
            <LayoutGrid className="size-4 text-muted-foreground" />
            <span>Edit shell layout</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton size="sm" tooltip="Sign in" onClick={() => setAuthDialogOpen(true)}>
            <LogIn className="size-4 text-muted-foreground" />
            <span>Sign in</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  const initials = session.user.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const menuContent = (
    <DropdownMenuContent
      {...resolveAccountMenuPlacement({
        variant,
        region,
        railSide,
        sidebarPosition,
        isMobile,
      })}
      sideOffset={4}
      className="w-(--account-menu-width)"
    >
      <DropdownMenuGroup>
        <DropdownMenuLabel className="font-normal">
          <span className="grid text-sm leading-compact">
            <span className="font-medium">{session.user.name}</span>
            <span className="text-xs text-muted-foreground">{session.user.email}</span>
            <span className="text-xs text-muted-foreground" role="status">
              {syncState === 'saved'
                ? 'All changes saved to your account'
                : syncState === 'syncing'
                  ? 'Syncing to your account…'
                  : syncState === 'offline'
                    ? 'Offline — changes saved locally'
                    : 'Sync conflict — local copy kept'}
            </span>
          </span>
        </DropdownMenuLabel>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      {availableProviders.map((provider) => (
        <DropdownMenuItem
          key={provider.id}
          onClick={() => void linkSocial({ provider: provider.id, callbackURL: '/' })}
        >
          <ProviderIcon path={provider.icon.path} />
          Link {provider.label}
        </DropdownMenuItem>
      ))}
      <DropdownMenuItem onClick={() => setGithubDialogOpen(true)}>
        <ProviderIcon path={siGithub.path} />
        {github.data?.state === 'connected' && github.data.login
          ? `GitHub: ${github.data.login}`
          : 'Connect GitHub'}
      </DropdownMenuItem>
      {/* Settings / Language / Edit shell layout live in the account
          submenu in every placement (2026-12-28) — the sidebar
          footer shows the account row only, no separate rows above it.
          Settings/Language still honour their location settings and
          shell-element placement (render null when placed elsewhere). */}
      <DropdownMenuSeparator />
      <AccountHostMenu />
      <AccountSettingsItem />
      <AccountAppearanceItem />
      <AccountLanguageMenu />
      <DropdownMenuItem onClick={() => setShellEditMode(true)}>
        <LayoutGrid className="size-4" />
        Edit shell layout
        {editLayoutShortcut ? (
          <DropdownMenuShortcut>{editLayoutShortcut}</DropdownMenuShortcut>
        ) : null}
      </DropdownMenuItem>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <LayoutGrid className="size-4" />
          Profile
          {profileState.activeProfileId ? (
            <span className="ms-auto text-xs text-muted-foreground">
              {profileState.activeProfileId}
            </span>
          ) : null}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          {allProfiles(profileState).map((profile) => (
            <DropdownMenuItem
              key={profile.manifest.id}
              onClick={async () => {
                await ensureAllBuiltinProfiles();
                const previous = getSettingsValues();
                const patch = profileActivationPatch(previous, profileState, profile.manifest.id);
                if (patch) applyProfilePatchWithUndo(previous, patch, profile.manifest.label);
              }}
            >
              {profile.manifest.label}
              {profileState.activeProfileId === profile.manifest.id ? (
                <span className="ms-auto text-xs text-muted-foreground">active</span>
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuItem onClick={() => setTwoFactorDialogOpen(true)}>
        <LogIn />
        Sign-in security
        {(session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled ? (
          <span className="ms-auto text-xs text-muted-foreground">on</span>
        ) : null}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => setSessionsDialogOpen(true)}>
        <LogIn />
        Devices and sessions
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={() =>
          void requestSignOut(t, async () => {
            if (getSettingsValues()['clipboard.clearOnLogout'] === true) {
              clearClipboardHistory(false);
            }
            await signOut();
            await queryClient.invalidateQueries();
          })
        }
      >
        <LogOut />
        Sign out
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  if (variant !== 'sidebar') {
    const activity = variant === 'activity';
    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size={activity ? 'icon' : 'sm'}
                className={
                  activity
                    ? '[--square-button-size:var(--activitybar-button-size)]'
                    : 'h-7 gap-2 px-1.5'
                }
                data-account-variant={activity ? 'activity' : 'bar'}
                aria-label="Account"
              />
            }
          >
            <Avatar className="size-(--account-bar-avatar-size) rounded-(--account-bar-avatar-radius)">
              <AvatarFallback className="rounded-(--account-bar-avatar-radius) text-(length:--account-bar-avatar-font-size)">
                {initials}
              </AvatarFallback>
            </Avatar>
            {activity ? null : (
              <>
                <span className="max-w-28 truncate text-xs font-medium">{session.user.name}</span>
                <ChevronsUpDown className="size-3.5 text-muted-foreground" />
              </>
            )}
          </DropdownMenuTrigger>
          {menuContent}
        </DropdownMenu>
        {githubDialogOpen ? (
          <Suspense fallback={null}>
            <GitHubConnectDialog open={githubDialogOpen} onOpenChange={setGithubDialogOpen} />
          </Suspense>
        ) : null}
        {twoFactorDialogOpen ? (
          <Suspense fallback={null}>
            <TwoFactorDialog open={twoFactorDialogOpen} onOpenChange={setTwoFactorDialogOpen} />
          </Suspense>
        ) : null}
        {sessionsDialogOpen ? (
          <Suspense fallback={null}>
            <SessionsDialog open={sessionsDialogOpen} onOpenChange={setSessionsDialogOpen} />
          </Suspense>
        ) : null}
      </>
    );
  }

  return (
    <>
      <SidebarMenu className="gap-0.5">
        {/* Signed in, Settings / Language / Edit shell layout are in
            the account submenu (menuContent above), not rows above the
            account row (2026-12-28). Signed out keeps the rows
            beside Sign in — there is no account menu yet. */}
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  tooltip={session.user.email}
                  aria-label="Account"
                  data-account-variant="sidebar"
                  className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
                />
              }
            >
              <Avatar className="size-(--account-avatar-size) rounded-(--account-avatar-radius)">
                <AvatarFallback className="rounded-(--account-avatar-radius) text-(length:--account-avatar-font-size)">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <span className="grid flex-1 text-start text-(length:--account-name-font-size) leading-compact">
                <span className="truncate font-medium">{session.user.name}</span>
                <span className="truncate text-(length:--account-detail-font-size) text-muted-foreground">
                  {session.user.email}
                </span>
              </span>
              <ChevronsUpDown className="ms-auto size-(--icon-size)" />
            </DropdownMenuTrigger>
            {menuContent}
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      {githubDialogOpen ? (
        <Suspense fallback={null}>
          <GitHubConnectDialog open={githubDialogOpen} onOpenChange={setGithubDialogOpen} />
        </Suspense>
      ) : null}
      {twoFactorDialogOpen ? (
        <Suspense fallback={null}>
          <TwoFactorDialog open={twoFactorDialogOpen} onOpenChange={setTwoFactorDialogOpen} />
        </Suspense>
      ) : null}
      {sessionsDialogOpen ? (
        <Suspense fallback={null}>
          <SessionsDialog open={sessionsDialogOpen} onOpenChange={setSessionsDialogOpen} />
        </Suspense>
      ) : null}
    </>
  );
}
