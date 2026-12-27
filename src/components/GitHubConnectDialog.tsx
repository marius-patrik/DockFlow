import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ExternalLink, LoaderCircle, RefreshCw, Unplug } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { siGithub } from '@/lib/brand-icons';
import { writeClipboardText } from '@/lib/clipboard';
import { BrandIcon } from '@/lib/file-icons';
import { githubHostLabel, normalizeGithubHostname } from '@/lib/github-enterprise';
import { useTRPC } from '@/lib/trpc';

/**
 * Connect GitHub via the GitHub CLI device flow (server:
 * src/server/github-auth.ts). Opening the dialog starts the flow: the
 * server spawns `gh auth login --web` and returns a one-time code to
 * enter at github.com/login/device. No GitHub OAuth app or callback URL
 * is involved. Status is polled while pending; the token never reaches
 * the client.
 */
export function GitHubConnectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [hostname, setHostname] = useState('github.com');
  const [hostnameError, setHostnameError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const toastedLoginRef = useRef<string | null>(null);

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries(trpc.githubAuth.pathFilter());
    void queryClient.invalidateQueries(trpc.integrations.pathFilter());
  }, [queryClient, trpc]);

  const status = useQuery({
    ...trpc.githubAuth.status.queryOptions(),
    enabled: open,
    refetchInterval: (query) => (query.state.data?.state === 'pending' ? 2_500 : false),
  });

  const start = useMutation(
    trpc.githubAuth.start.mutationOptions({
      onSuccess: (data) => {
        queryClient.setQueryData(trpc.githubAuth.status.queryKey(), data);
      },
    }),
  );
  const cancel = useMutation(
    trpc.githubAuth.cancel.mutationOptions({
      onSuccess: (data) => {
        queryClient.setQueryData(trpc.githubAuth.status.queryKey(), data);
        invalidate();
      },
    }),
  );
  const disconnect = useMutation(
    trpc.githubAuth.disconnect.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: 'GitHub disconnected' });
        onOpenChange(false);
      },
      onError: (error) =>
        toast.add({ title: 'Could not disconnect GitHub', description: error.message }),
    }),
  );

  useEffect(() => {
    if (!open) {
      startedRef.current = false;
      return;
    }
    // Wait for the first status read so reopening while already
    // connected shows the connection instead of spawning a new flow.
    if (startedRef.current || status.isPending) return;
    startedRef.current = true;
    setCancelled(false);
    setCopied(false);
    setHostnameError(null);
    if (status.data?.hostname) setHostname(status.data.hostname);
  }, [open, status.isPending, status.data?.hostname]);

  const data = status.data ?? start.data;
  const state = cancelled ? 'not-connected' : (data?.state ?? 'starting');

  const sawPendingRef = useRef(false);
  useEffect(() => {
    if (state === 'pending') sawPendingRef.current = true;
    if (
      state === 'connected' &&
      sawPendingRef.current &&
      data?.login &&
      toastedLoginRef.current !== data.login
    ) {
      toastedLoginRef.current = data.login;
      invalidate();
      toast.add({ title: `GitHub connected as @${data.login}` });
    }
    if (state !== 'connected') toastedLoginRef.current = null;
  }, [state, data?.login, invalidate]);

  const handleOpenChange = (next: boolean) => {
    if (!next && state === 'pending') {
      // Closing mid-flow abandons it; don't leave gh polling server-side.
      setCancelled(true);
      cancel.mutate();
    }
    onOpenChange(next);
  };

  const copyCode = async (code: string) => {
    // history: false — the one-time code must not land in clipboard history.
    if (await writeClipboardText(code, { history: false })) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    }
  };

  const expiresInMinutes = data?.expiresAt
    ? Math.max(0, Math.round((new Date(data.expiresAt).getTime() - Date.now()) / 60_000))
    : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BrandIcon icon={siGithub} className="size-5" />
            Connect GitHub
          </DialogTitle>
          <DialogDescription>
            Authorise Dockflow with a one-time device code — no OAuth app or callback URL needed.
            The token is stored encrypted on the server.
          </DialogDescription>
        </DialogHeader>

        {state === 'starting' || (state === 'pending' && !data?.code) ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            Asking GitHub for a one-time code…
          </div>
        ) : state === 'pending' && data?.code ? (
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                1. Copy this one-time code
              </span>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-md border bg-muted px-4 py-3 text-center font-mono text-3xl font-semibold tracking-[0.2em]">
                  {data.code}
                </code>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-12 shrink-0"
                  aria-label="Copy one-time code"
                  onClick={() => void copyCode(data.code as string)}
                >
                  {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
                </Button>
              </div>
            </div>
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                2. Enter it on GitHub and authorise
              </span>
              <Button
                variant="outline"
                onClick={() =>
                  window.open(data.url ?? 'https://github.com/login/device', '_blank', 'noreferrer')
                }
              >
                <ExternalLink className="size-4" />
                Open {data.hostname}/login/device
              </Button>
            </div>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Waiting for authorisation…
              {expiresInMinutes !== null ? ` Code expires in ~${expiresInMinutes} min.` : ''}
            </p>
          </div>
        ) : state === 'connected' ? (
          <div className="grid gap-3 py-2">
            <div className="flex items-center gap-3">
              <Avatar className="size-10 rounded-lg">
                {data?.avatarUrl ? <AvatarImage src={data.avatarUrl} alt="" /> : null}
                <AvatarFallback className="rounded-lg">
                  {data?.login?.slice(0, 2).toUpperCase() ?? 'GH'}
                </AvatarFallback>
              </Avatar>
              <div className="grid">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Check className="size-4 text-[var(--success)]" />
                  Connected as @{data?.login}
                </span>
                <span className="text-xs text-muted-foreground">
                  {githubHostLabel(data?.hostname ?? 'github.com')}
                </span>
                {data?.scopes ? (
                  <span className="text-xs text-muted-foreground">Scopes: {data.scopes}</span>
                ) : null}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Disconnecting removes the token from Dockflow and the server&apos;s GitHub CLI config.
              To also revoke it on GitHub, visit {data?.hostname ?? 'github.com'}
              /settings/applications.
            </p>
          </div>
        ) : state === 'expired' || state === 'error' ? (
          <div className="grid gap-3 py-2">
            <p className="text-sm text-destructive">
              {data?.error ??
                (state === 'expired'
                  ? 'The one-time code expired. Start again to get a new code.'
                  : 'GitHub login failed.')}
            </p>
            <div className="grid gap-1.5">
              <Label htmlFor="github-hostname">Hostname</Label>
              <Input
                id="github-hostname"
                value={hostname}
                onChange={(event) => {
                  setHostname(event.target.value);
                  setHostnameError(null);
                }}
                placeholder="github.com or github.example.com"
                autoComplete="off"
                spellCheck={false}
              />
              {hostnameError ? <p className="text-sm text-destructive">{hostnameError}</p> : null}
            </div>
          </div>
        ) : (
          <div className="grid gap-3 py-2">
            <p className="text-sm text-muted-foreground">
              {data && !data.ghAvailable
                ? 'The GitHub CLI (gh) is not available on the server. Install it or set GH_BIN to its path, then try again.'
                : 'Not connected yet. Choose the host, then start the device flow to get a one-time code.'}
            </p>
            <div className="grid gap-1.5">
              <Label htmlFor="github-hostname">Hostname</Label>
              <Input
                id="github-hostname"
                value={hostname}
                onChange={(event) => {
                  setHostname(event.target.value);
                  setHostnameError(null);
                }}
                placeholder="github.com or github.example.com"
                autoComplete="off"
                spellCheck={false}
              />
              <p className="text-xs text-muted-foreground">
                github.com, or your GitHub Enterprise Server hostname.
              </p>
              {hostnameError ? <p className="text-sm text-destructive">{hostnameError}</p> : null}
            </div>
          </div>
        )}

        {start.isError ? <p className="text-sm text-destructive">{start.error.message}</p> : null}

        <DialogFooter>
          {state === 'pending' || state === 'starting' ? (
            <Button
              variant="ghost"
              disabled={cancel.isPending}
              onClick={() => {
                setCancelled(true);
                cancel.mutate();
              }}
            >
              Cancel
            </Button>
          ) : state === 'connected' ? (
            <>
              <Button
                variant="ghost"
                className="text-destructive"
                disabled={disconnect.isPending}
                onClick={() => disconnect.mutate()}
              >
                <Unplug className="size-4" />
                Disconnect
              </Button>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button
                disabled={start.isPending}
                onClick={() => {
                  let normalized: string;
                  try {
                    normalized = normalizeGithubHostname(hostname);
                  } catch (error) {
                    setHostnameError(error instanceof Error ? error.message : 'Invalid hostname');
                    return;
                  }
                  setHostname(normalized);
                  setCancelled(false);
                  start.mutate({ hostname: normalized });
                }}
              >
                <RefreshCw className="size-4" />
                {state === 'not-connected' ? 'Connect GitHub' : 'Try again'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
