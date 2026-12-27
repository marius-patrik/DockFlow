import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { siApple, siGithub, siGoogle } from 'simple-icons';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { linkSocial, signIn, signOut, signUp, useSession } from '@/lib/auth-client';
import { useTRPC } from '@/lib/trpc';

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

export function AuthControls() {
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const { data: configured } = useQuery(trpc.authProviders.queryOptions());
  const availableProviders = providers.filter((provider) => configured?.[provider.id]);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (isPending) {
    return <span className="text-xs text-muted-foreground">…</span>;
  }

  if (session) {
    const initials = session.user.name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="sm" className="gap-2">
              <Avatar className="size-6">
                <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
              </Avatar>
              {session.user.name}
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{session.user.email}</DropdownMenuLabel>
          </DropdownMenuGroup>
          {availableProviders.length > 0 ? <DropdownMenuSeparator /> : null}
          {availableProviders.map((provider) => (
            <DropdownMenuItem
              key={provider.id}
              onClick={() => void linkSocial({ provider: provider.id, callbackURL: '/' })}
            >
              <ProviderIcon path={provider.icon.path} />
              Link {provider.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={async () => {
              await signOut();
              await queryClient.invalidateQueries();
            }}
          >
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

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
      <DialogTrigger render={<Button size="sm" />}>Sign in</DialogTrigger>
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
        <div className="grid gap-3">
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
              onKeyDown={(event) => {
                if (event.key === 'Enter') void submit();
              }}
            />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button onClick={() => void submit()} disabled={busy || !email || !password}>
            {busy ? 'Working…' : mode === 'sign-up' ? 'Create account' : 'Sign in'}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up');
              setError(null);
            }}
          >
            {mode === 'sign-up' ? 'Already have an account? Sign in' : 'New here? Create account'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
