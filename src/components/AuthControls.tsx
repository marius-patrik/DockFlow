import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleUserRound, LogIn } from 'lucide-react';
import { useState } from 'react';
import { ChevronsUpDown, LayoutGrid, LogOut } from '@/components/AnimatedIcon';
import { GitHubConnectDialog } from '@/components/GitHubConnectDialog';
import { AccountLanguageMenu, SignedOutLanguageMenu } from '@/components/LanguageMenu';
import { AccountSettingsItem, SignedOutSettingsButton } from '@/components/SettingsButton';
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
import { siApple, siGithub, siGoogle } from '@/lib/brand-icons';
import { clearClipboardHistory } from '@/lib/clipboard';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { getSettingsValues, updateSettingsValues, useSetting } from '@/lib/settings';
import {
  allProfiles,
  ensureBuiltinProfile,
  parseProfileState,
  profileActivationPatch,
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
export function AccountMenu({ variant = 'sidebar' }: { variant?: 'sidebar' | 'bar' | 'activity' }) {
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
          <CircleUserRound className="size-(--activitybar-icon-size)" />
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
      <SidebarMenu>
        <SidebarMenuItem>
          <SignedOutSettingsButton />
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SignedOutLanguageMenu />
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip={`Edit shell layout${editLayoutShortcut ? ` (${editLayoutShortcut})` : ''}`}
            onClick={() => setShellEditMode(true)}
          >
            <LayoutGrid />
            <span>Edit shell layout</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton tooltip="Sign in" onClick={() => setAuthDialogOpen(true)}>
            <LogIn />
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
      className="w-60"
    >
      <DropdownMenuGroup>
        <DropdownMenuLabel className="font-normal">
          <span className="grid text-sm leading-tight">
            <span className="font-medium">{session.user.name}</span>
            <span className="text-xs text-muted-foreground">{session.user.email}</span>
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
            <LayoutGrid />
            Edit shell layout
            {editLayoutShortcut ? (
              <DropdownMenuShortcut>{editLayoutShortcut}</DropdownMenuShortcut>
            ) : null}
          </DropdownMenuItem>
        </>
      ) : null}
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <LayoutGrid />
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
                await ensureBuiltinProfile(profile.manifest.id);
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
                aria-label="Account"
              />
            }
          >
            <Avatar className={activity ? 'size-6 rounded-full' : 'size-6 rounded-md'}>
              <AvatarFallback
                className={activity ? 'rounded-full text-[10px]' : 'rounded-md text-[10px]'}
              >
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
        <GitHubConnectDialog open={githubDialogOpen} onOpenChange={setGithubDialogOpen} />
      </>
    );
  }

  return (
    <>
      <SidebarMenu>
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
            tooltip={`Edit shell layout${editLayoutShortcut ? ` (${editLayoutShortcut})` : ''}`}
            onClick={() => setShellEditMode(true)}
          >
            <LayoutGrid />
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
                  className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
                />
              }
            >
              <Avatar className="size-8 rounded-lg">
                <AvatarFallback className="rounded-lg text-xs">{initials}</AvatarFallback>
              </Avatar>
              <span className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{session.user.name}</span>
                <span className="truncate text-xs text-muted-foreground">{session.user.email}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4" />
            </DropdownMenuTrigger>
            {menuContent}
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <GitHubConnectDialog open={githubDialogOpen} onOpenChange={setGithubDialogOpen} />
    </>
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

  const submit = async () => {
    setBusy(true);
    setError(null);
    const result =
      mode === 'sign-up'
        ? await signUp.email({ name: name || email.split('@')[0], email, password })
        : await signIn.email({ email, password });
    setBusy(false);
    if (result.error) {
      setError(result.error.message ?? 'Authentication failed');
      return;
    }
    setOpen(false);
    setPassword('');
    await queryClient.invalidateQueries();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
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
          <div className="grid gap-1.5">
            <Label htmlFor="auth-email">Email</Label>
            <Input
              id="auth-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="auth-password">Password</Label>
            <Input
              id="auth-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
            />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button type="submit" disabled={busy || !email || !password}>
              {busy ? 'Working…' : mode === 'sign-up' ? 'Create account' : 'Sign in'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up');
                setError(null);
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
