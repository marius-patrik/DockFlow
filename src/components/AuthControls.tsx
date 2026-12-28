import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleUserRound, LogIn } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { ChevronsUpDown, Eye, EyeOff, LayoutGrid, LogOut } from '@/components/AnimatedIcon';

// GitHub connect dialog loads on first open (perf budget).
const GitHubConnectDialog = lazy(() =>
  import('@/components/GitHubConnectDialog').then((m) => ({ default: m.GitHubConnectDialog })),
);

import { FormErrorSummary, focusFormField, RequiredMark } from '@/components/FormErrorSummary';
import { AccountLanguageMenu, SignedOutLanguageMenu } from '@/components/LanguageMenu';
import { AccountSettingsItem, SignedOutSettingsButton } from '@/components/SettingsButton';
import { Tip } from '@/components/Tip';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { linkSocial, signIn, signOut, signUp, useSession } from '@/lib/auth-client';
import { authErrorMessage } from '@/lib/auth-form/auth-error-message';
import { estimatePasswordStrength } from '@/lib/auth-form/estimate-password-strength';
import { validateAuthEmail } from '@/lib/auth-form/validate-auth-email';
import {
  AUTH_PASSWORD_MIN_LENGTH,
  validateAuthPassword,
} from '@/lib/auth-form/validate-auth-password';
import { siApple, siGithub, siGoogle } from '@/lib/brand-icons';
import { clearClipboardHistory } from '@/lib/clipboard';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { getSettingsValues, updateSettingsValues, useSetting } from '@/lib/settings';
import {
  allProfiles,
  ensureBuiltinProfile,
  parseProfileState,
  profileActivationPatch,
  profileChain,
} from '@/lib/theme-stack';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

const providers = [
  { id: 'github', label: 'GitHub', icon: siGithub },
  { id: 'google', label: 'Google', icon: siGoogle },
  { id: 'apple', label: 'Apple', icon: siApple },
] as const;

function ProviderIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function useAvailableProviders() {
  const trpc = useTRPC();
  const { data: configured } = useQuery(trpc.authProviders.queryOptions());
  return providers.filter((provider) => configured?.[provider.id]);
}

/**
 * The one and only account control, in the sidebar footer.
 * Signed out: a Sign in button. Signed in: avatar/name/email menu with
 * provider linking and sign out.
 */
export function AccountMenu({
  variant = 'sidebar',
}: {
  variant?: 'sidebar' | 'bar' | 'activity' | undefined;
}) {
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const [githubDialogOpen, setGithubDialogOpen] = useState(false);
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
          className="size-(--activitybar-button-size)"
          aria-label="Sign in"
          onClick={() => setAuthDialogOpen(true)}
        >
          <CircleUserRound className="size-5" />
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
            <LayoutGrid size={16} className="size-4" /> Edit layout
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5"
            onClick={() => setAuthDialogOpen(true)}
          >
            <LogIn size={16} className="size-4" /> Sign in
          </Button>
        </span>
      );
    }
    return (
      <SidebarMenu className="shrink-0 gap-0.5 border-t border-sidebar-border pt-1">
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
            <LayoutGrid size={16} className="text-muted-foreground" />
            <span>Edit shell layout</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton size="sm" tooltip="Sign in" onClick={() => setAuthDialogOpen(true)}>
            <LogIn size={16} className="text-muted-foreground" />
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
      side={
        variant === 'activity'
          ? 'right'
          : variant === 'bar'
            ? 'bottom'
            : isMobile
              ? 'bottom'
              : 'right'
      }
      align="end"
      sideOffset={4}
      className="w-(--account-menu-width)"
    >
      <DropdownMenuGroup>
        <DropdownMenuLabel className="font-normal">
          <span className="grid min-w-0 text-sm leading-tight">
            <span className="truncate font-medium">{session.user.name}</span>
            <span className="truncate text-xs text-muted-foreground">{session.user.email}</span>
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
      {variant !== 'sidebar' ? (
        <>
          <DropdownMenuSeparator />
          <AccountSettingsItem />
          <AccountLanguageMenu />
          <DropdownMenuItem onClick={() => setShellEditMode(true)}>
            <LayoutGrid size={16} />
            Edit shell layout
            {editLayoutShortcut ? (
              <DropdownMenuShortcut>{editLayoutShortcut}</DropdownMenuShortcut>
            ) : null}
          </DropdownMenuItem>
        </>
      ) : null}
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <LayoutGrid size={16} />
          Profile
          {profileState.activeProfileId ? (
            <span className="ml-auto text-xs text-muted-foreground">
              {profileState.activeProfileId}
            </span>
          ) : null}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          {allProfiles(profileState).map((profile) => (
            <DropdownMenuItem
              key={profile.manifest.id}
              onClick={async () => {
                await Promise.all(
                  profileChain(profileState, profile.manifest.id).map((entry) =>
                    ensureBuiltinProfile(entry.manifest.id),
                  ),
                );
                const patch = profileActivationPatch(
                  getSettingsValues(),
                  profileState,
                  profile.manifest.id,
                );
                if (patch) updateSettingsValues(patch);
              }}
            >
              {profile.manifest.label}
              {profileState.activeProfileId === profile.manifest.id ? (
                <span className="ml-auto text-xs text-muted-foreground">active</span>
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={async () => {
          if (getSettingsValues()['clipboard.clearOnLogout'] === true) {
            clearClipboardHistory(false);
          }
          await signOut();
          await queryClient.invalidateQueries();
        }}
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
                className={activity ? 'size-(--activitybar-button-size)' : 'h-7 gap-2 px-1.5'}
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
      </>
    );
  }

  return (
    <>
      <SidebarMenu className="shrink-0 gap-0.5 border-t border-sidebar-border pt-1">
        {/* Discoverability (audit UX 1/8): signed-in keeps the same
            Settings / Language / Edit-layout rows signed-out has, instead
            of hiding them inside the account dropdown. They respect the
            location settings (render null when placed elsewhere/hidden)
            and collapse to icons with tooltips in the rail. */}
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
            <LayoutGrid size={16} className="text-muted-foreground" />
            <span>Edit shell layout</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  tooltip={session.user.email}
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
              <span className="grid flex-1 text-left text-(length:--account-name-font-size) leading-tight">
                <span className="truncate font-medium">{session.user.name}</span>
                <span className="truncate text-(length:--account-detail-font-size) text-muted-foreground">
                  {session.user.email}
                </span>
              </span>
              <ChevronsUpDown className="ml-auto size-4" />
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
    </>
  );
}

/** Four-segment sign-up strength meter; the text label carries the meaning. */
function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = estimatePasswordStrength(password);
  return (
    <div id="auth-password-hint" className="flex items-center gap-2">
      <div className="flex flex-1 gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((segment) => (
          <span
            key={segment}
            className={`h-1 flex-1 rounded-full ${
              password && segment <= strength.score ? 'bg-primary' : 'bg-muted'
            }`}
          />
        ))}
      </div>
      <span className="text-xs text-muted-foreground">
        {password ? strength.label : `At least ${AUTH_PASSWORD_MIN_LENGTH} characters`}
      </span>
    </div>
  );
}

/** Global sign-in dialog, mounted once in App and opened via the store. */
export function AuthDialog() {
  const open = useAppStore((state) => state.authDialogOpen);
  const setOpen = useAppStore((state) => state.setAuthDialogOpen);
  const availableProviders = useAvailableProviders();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [touched, setTouched] = useState({ email: false, password: false });
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const emailError = touched.email ? validateAuthEmail(email) : null;
  const passwordError = touched.password ? validateAuthPassword(password, mode) : null;
  // Summary mirrors the inline errors once a submit has failed
  // (UX phase 30); it clears itself as fields are fixed.
  const formErrors = submitAttempted
    ? collectFormErrors([
        { fieldId: 'auth-email', label: 'Email', message: emailError },
        { fieldId: 'auth-password', label: 'Password', message: passwordError },
      ])
    : [];

  const close = (next: boolean) => {
    if (!next) {
      setPassword('');
      setError(null);
      setSubmitAttempted(false);
      setTouched({ email: false, password: false });
      setShowPassword(false);
      setCapsLock(false);
    }
    setOpen(next);
  };

  const submit = async () => {
    setTouched({ email: true, password: true });
    const errors = collectFormErrors([
      { fieldId: 'auth-email', label: 'Email', message: validateAuthEmail(email) },
      {
        fieldId: 'auth-password',
        label: 'Password',
        message: validateAuthPassword(password, mode),
      },
    ]);
    if (errors.length > 0) {
      // Explain, don't just refuse: summary + focus first error.
      setSubmitAttempted(true);
      const firstFieldId = firstFormErrorFieldId(errors);
      if (firstFieldId) focusFormField(firstFieldId);
      return;
    }
    setSubmitAttempted(false);
    setBusy(true);
    setError(null);
    const result =
      mode === 'sign-up'
        ? await signUp.email({
            name: name || email.trim().split('@')[0],
            email: email.trim(),
            password,
          })
        : await signIn.email({ email: email.trim(), password });
    setBusy(false);
    if (result.error) {
      setError(authErrorMessage(result.error, mode));
      return;
    }
    close(false);
    await queryClient.invalidateQueries();
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === 'sign-up' ? 'Create account' : 'Welcome back'}</DialogTitle>
          <DialogDescription>
            {mode === 'sign-up'
              ? 'Create a Dockflow account with email and password.'
              : 'Sign in to your Dockflow account.'}
          </DialogDescription>
        </DialogHeader>
        {availableProviders.length > 0 ? (
          <div className="grid gap-2">
            {availableProviders.map((provider) => (
              <Button
                key={provider.id}
                variant="outline"
                onClick={() => void signIn.social({ provider: provider.id, callbackURL: '/' })}
              >
                <ProviderIcon path={provider.icon.path} />
                Continue with {provider.label}
              </Button>
            ))}
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              or with email
              <span className="h-px flex-1 bg-border" />
            </div>
          </div>
        ) : null}
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {mode === 'sign-up' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="auth-name">Name</Label>
              <Input
                id="auth-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
              />
            </div>
          ) : null}
          <FormErrorSummary errors={formErrors} />
          <div className="grid gap-1.5">
            <Label htmlFor="auth-email">
              Email
              <RequiredMark />
            </Label>
            <Input
              id="auth-email"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
              autoComplete="email"
              aria-required="true"
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? 'auth-email-error' : undefined}
            />
            {emailError ? (
              <p id="auth-email-error" className="text-xs text-destructive">
                {emailError}
              </p>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="auth-password">
              Password
              <RequiredMark />
            </Label>
            <div className="relative">
              <Input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onBlur={() => {
                  setTouched((prev) => ({ ...prev, password: true }));
                  setCapsLock(false);
                }}
                onKeyDown={(event) => setCapsLock(event.getModifierState('CapsLock'))}
                onKeyUp={(event) => setCapsLock(event.getModifierState('CapsLock'))}
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                aria-required="true"
                aria-invalid={passwordError ? true : undefined}
                aria-describedby={
                  passwordError
                    ? 'auth-password-error'
                    : mode === 'sign-up'
                      ? 'auth-password-hint'
                      : undefined
                }
                className="pr-9"
              />
              <Tip content={showPassword ? 'Hide password' : 'Show password'}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
              </Tip>
            </div>
            {capsLock ? (
              <p aria-live="polite" className="text-xs text-muted-foreground">
                Caps Lock is on.
              </p>
            ) : null}
            {passwordError ? (
              <p id="auth-password-error" className="text-xs text-destructive">
                {passwordError}
              </p>
            ) : mode === 'sign-up' ? (
              <PasswordStrengthMeter password={password} />
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button type="submit" disabled={busy}>
              {busy ? 'Working…' : mode === 'sign-up' ? 'Create account' : 'Sign in'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up');
                setError(null);
                setSubmitAttempted(false);
                setTouched({ email: false, password: false });
                setCapsLock(false);
              }}
            >
              {mode === 'sign-up' ? 'Already have an account? Sign in' : 'New here? Create account'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
          <CircleUserRound className="size-(--activitybar-icon-size)" />
            <LayoutGrid className="size-4" /> Edit layout
            <LogIn className="size-4" /> Sign in
          <SidebarMenuButton tooltip="Sign in" onClick={() => setAuthDialogOpen(true)}>
            <LogIn size={16} />
            <LayoutGrid />
          <LayoutGrid />
              <ChevronsUpDown className="ml-auto size-(--account-chevron-size)" />
