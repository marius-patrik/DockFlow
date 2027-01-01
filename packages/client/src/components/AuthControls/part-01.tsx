/** Part 1 of 2 — split from ../AuthControls.tsx; entry re-exports all parts. */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleUserRound, LogIn } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronsUpDown, LayoutGrid, LogOut } from '@/components/AnimatedIcon';

// GitHub connect dialog loads on first open (perf budget).
export const GitHubConnectDialog = lazy(() =>
  import('@/store/register-forge-host')
    .then(() => import('@dockflow/plugin-forge/components/GitHubConnectDialog'))
    .then((m) => ({ default: m.GitHubConnectDialog })),
);
export const TwoFactorDialog = lazy(() =>
  import('@/components/TwoFactorDialog').then((m) => ({ default: m.TwoFactorDialog })),
);
const SessionsDialog = lazy(() =>
  import('@/components/SessionsDialog').then((m) => ({ default: m.SessionsDialog })),
);

import {
  AccountAppearanceItem,
  AccountSettingsItem,
  SignedOutSettingsButton,
} from '@dockflow/plugin-preferences/components/SettingsButton';
import { AccountHostMenu } from '@dockflow/plugin-remote/components/HostSwitcher';
import { AccountLanguageMenu, SignedOutLanguageMenu } from '@/components/LanguageMenu';
import { applyProfilePatchWithUndo } from '@/components/profile-patch-undo';
import '@/store/register-preferences-host';
import '@/store/register-remote-host';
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
import { estimatePasswordStrength } from '@/lib/auth-form/estimate-password-strength';
import { passkeySignInDiagnostic } from '@/lib/auth-form/passkey-sign-in-diagnostic';
import { passkeySupport } from '@/lib/auth-form/passkey-support';
import { passwordStrengthLabel } from '@/lib/auth-form/password-strength-label';
import { AUTH_PASSWORD_MIN_LENGTH } from '@/lib/auth-form/validate-auth-password';
import { siApple, siGithub, siGoogle } from '@/lib/brand-icons';
import { clearClipboardHistory } from '@/lib/clipboard';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { requestSignOut } from '@/lib/session/request-sign-out';
import { getSettingsValues, useSetting } from '@/lib/settings';
import { useSyncState } from '@/lib/sync-status';
import {
  allProfiles,
  ensureAllBuiltinProfiles,
  parseProfileState,
  profileActivationPatch,
} from '@/lib/theme-stack';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

export const providers = [
  { id: 'github', label: 'GitHub', icon: siGithub },
  { id: 'google', label: 'Google', icon: siGoogle },
  { id: 'apple', label: 'Apple', icon: siApple },
] as const;

export function ProviderIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export function useAvailableProviders() {
  const trpc = useTRPC();
  const { data: configured } = useQuery(trpc.authProviders.queryOptions());
  return providers.filter((provider) => configured?.[provider.id]);
}

/** Passkey UI shows only when the server has an RP config covering
 * this origin and the browser supports it (.agents/requirements/passkeys.md). */
export function usePasskeyEnabled() {
  const trpc = useTRPC();
  const { data: configured } = useQuery(trpc.authProviders.queryOptions());
  const [conditionalUi, setConditionalUi] = useState(false);
  useEffect(() => {
    let live = true;
    void (async () => {
      const available =
        typeof PublicKeyCredential !== 'undefined' &&
        typeof PublicKeyCredential.isConditionalMediationAvailable === 'function'
          ? await PublicKeyCredential.isConditionalMediationAvailable().catch((error) => {
              ignoreCaughtError(
                'check conditional passkey mediation',
                error,
                'a refused or unsupported check reads as unavailable',
              );
              return false;
            })
          : false;
      if (live) setConditionalUi(available);
    })();
    return () => {
      live = false;
    };
  }, []);
  const isSecureContext = typeof window !== 'undefined' && window.isSecureContext;
  const hasPublicKeyCredential = typeof PublicKeyCredential !== 'undefined';
  const support = passkeySupport({
    isSecureContext,
    hasPublicKeyCredential,
    conditionalMediationAvailable: conditionalUi,
  });
  const originMatches =
    typeof window !== 'undefined' &&
    (configured?.passkeyOrigins ?? []).includes(window.location.origin);
  return {
    enabled: Boolean(configured?.passkey) && originMatches && support.supported,
    conditionalUi: support.conditionalUi,
    // Why the button is absent when the server has passkeys but this
    // page cannot run the ceremony (PLAN row 63); null when enabled
    // or when the server has no passkeys at all.
    diagnostic: passkeySignInDiagnostic({
      configLoaded: configured !== undefined,
      serverConfigured: Boolean(configured?.passkey),
      ceremonyOrigins: configured?.passkeyOrigins ?? [],
      currentOrigin: typeof window !== 'undefined' ? window.location.origin : '',
      isSecureContext,
      hasPublicKeyCredential,
    }),
  };
}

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
        <DropdownMenuLabel className="min-w-0 font-normal">
          {/* min-w-0 + truncate: the menu width is the adjustable
              --account-menu-width token and the popup hides x-overflow,
              so a long name/email must ellipsise inside the menu
              instead of clipping at its edge. */}
          <span className="grid min-w-0 text-sm leading-compact">
            <span className="truncate font-medium">{session.user.name}</span>
            <span className="truncate text-xs text-muted-foreground">{session.user.email}</span>
            <span className="truncate text-xs text-muted-foreground" role="status">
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
          <span className="min-w-0 truncate">Profile</span>
          {profileState.activeProfileId ? (
            <span className="ms-auto min-w-0 truncate text-xs text-muted-foreground">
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
              <span className="min-w-0 flex-1 truncate">{profile.manifest.label}</span>
              {profileState.activeProfileId === profile.manifest.id ? (
                <span className="ms-auto shrink-0 text-xs text-muted-foreground">active</span>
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

/**
 * Four-segment sign-up strength meter; the text label carries the
 * meaning. zxcvbn loads lazily on first password input so the shell
 * bundle stays lean; the lightweight estimator covers the gap.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  const [zxcvbn, setZxcvbn] = useState<{
    score: number;
    warning: string;
    suggestions: string[];
  } | null>(null);
  useEffect(() => {
    if (!password) {
      setZxcvbn(null);
      return;
    }
    let cancelled = false;
    void import('@dockflow/plugin-keychain/functions/keychain-crypto/password-strength')
      .then((module) => {
        if (!cancelled) setZxcvbn(module.passwordStrength(password));
      })
      .catch(() => {
        // Estimator below already covers the meter; a failed lazy
        // chunk must not surface as an unhandled rejection.
        if (!cancelled) setZxcvbn(null);
      });
    return () => {
      cancelled = true;
    };
  }, [password]);
  const strength = zxcvbn
    ? passwordStrengthLabel(zxcvbn.score)
    : estimatePasswordStrength(password);
  const hint = zxcvbn?.warning || zxcvbn?.suggestions[0];
  const label = t(
    (
      [
        'authForm.strengthWeak',
        'authForm.strengthFair',
        'authForm.strengthGood',
        'authForm.strengthStrong',
      ] as const
    )[strength.score],
  );
  return (
    <div id="auth-password-hint" className="grid gap-1">
      <div className="flex items-center gap-2">
        <meter
          className="sr-only"
          aria-label={t('authForm.passwordStrength', { label })}
          min={0}
          max={3}
          value={password ? strength.score : 0}
        />
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {[0, 1, 2, 3].map((segment) => (
            <span
              key={segment}
              className={`h-1 flex-1 rounded-full ${
                password && segment <= strength.score
                  ? strength.score === 0
                    ? 'bg-destructive'
                    : 'bg-primary'
                  : 'bg-muted'
              }`}
            />
          ))}
        </div>
        <span aria-live="polite" className="text-xs text-muted-foreground">
          {password ? label : t('authForm.atLeastCharacters', { count: AUTH_PASSWORD_MIN_LENGTH })}
        </span>
      </div>
      {password && hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
export { SessionsDialog } from '../SessionsDialog';
