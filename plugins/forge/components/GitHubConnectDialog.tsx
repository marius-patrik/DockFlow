import { siGithub } from '@dockflow/lib/brand-icons';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { writeClipboardText } from '@dockflow/lib/clipboard';
import { MultiStepProgress } from '@dockflow/lib/components/MultiStepProgress';
import { MultiStepSummary } from '@dockflow/lib/components/MultiStepSummary';
import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { toast } from '@dockflow/lib/components/ui/toast';
import { flowProgress } from '@dockflow/lib/multi-step-flow/flow-progress';
import { previousStepId } from '@dockflow/lib/multi-step-flow/previous-step-id';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ExternalLink, LoaderCircle, RefreshCw, Unplug } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubConnectStepId } from '../functions/github-connect-step-id';
import { normalizeGithubHostname } from '../functions/github-enterprise';
import { githubPatCreateUrl } from '../functions/github-pat/github-pat-create-url';
import { normalizeGithubPat } from '../functions/github-pat/normalize-github-pat';
import { getForgeHost } from './forge-host/get-forge-host';

/**
 * Connect GitHub (server: packages/server/src/github-auth.ts) with
 * any supported option: the install's own OAuth app (public
 * client_id device flow over HTTPS, no secret), the GitHub CLI
 * device flow, or a personal access token. Device-code options
 * return a one-time code to enter at <host>/login/device; status
 * is polled while pending and the token never reaches the client.
 * When no OAuth app is configured on the host, the OAuth option
 * shows honest setup guidance instead of a dead button.
 */
/** True when the entered host is not the OAuth app's registered host. */
function oauthHostMismatch(hostname: string, oauthHostname: string | null): boolean {
  if (!oauthHostname) return false;
  try {
    return normalizeGithubHostname(hostname) !== oauthHostname;
  } catch (error) {
    ignoreCaughtError('parse github oauth host', error, 'an unparseable host counts as a mismatch');
    return true;
  }
}

/** PAT creation link, or null while the entered host is unvalidatable. */
function patCreateUrlOrNull(hostname: string): string | null {
  try {
    return githubPatCreateUrl(hostname.trim() || 'github.com');
  } catch (error) {
    ignoreCaughtError('build github pat url', error, 'no creation link for an invalid host');
    return null;
  }
}

export function GitHubConnectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const BrandIcon = getForgeHost().brandIcon;
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [hostname, setHostname] = useState('github.com');
  const [hostnameError, setHostnameError] = useState<string | null>(null);
  const [method, setMethod] = useState<'device' | 'pat' | 'oauth'>('device');
  const [pat, setPat] = useState('');
  const [patError, setPatError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const toastedLoginRef = useRef<string | null>(null);

  const invalidate = useCallback(() => {
    fireAndForget(
      'invalidate github auth queries',
      queryClient.invalidateQueries(trpc.githubAuth.pathFilter()),
    );
    fireAndForget(
      'invalidate integrations queries',
      queryClient.invalidateQueries(trpc.integrations.pathFilter()),
    );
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
  const startOauth = useMutation(
    trpc.githubAuth.startOauth.mutationOptions({
      onSuccess: (data) => {
        queryClient.setQueryData(trpc.githubAuth.status.queryKey(), data);
      },
    }),
  );
  const connectPat = useMutation(
    trpc.githubAuth.connectPat.mutationOptions({
      onSuccess: (data) => {
        queryClient.setQueryData(trpc.githubAuth.status.queryKey(), data);
        if (data.state === 'connected') {
          setPat('');
          setPatError(null);
          invalidate();
        } else {
          setPatError(data.error);
        }
      },
      onError: (error) => setPatError(error.message),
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
        toast.add({ title: t('repository.connectDialog.disconnected') });
        onOpenChange(false);
      },
      onError: (error) =>
        toast.add({
          title: t('repository.connectDialog.disconnectFailed'),
          description: error.message,
        }),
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
    // Start on an option this host actually offers: own OAuth app
    // when configured, else the gh device flow, else a token.
    if (status.data?.oauthConfigured) setMethod('oauth');
    else if (status.data && !status.data.deviceFlowEnabled) setMethod('pat');
    else setMethod('device');
  }, [open, status.isPending, status.data]);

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
      toast.add({ title: t('repository.connectDialog.connectedAs', { login: data.login }) });
    }
    if (state !== 'connected') toastedLoginRef.current = null;
  }, [state, data?.login, invalidate, t]);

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

  // Multi-step flow (UX §18): host -> device code -> connected, with
  // progress throughout, Back from the code step keeping the entered
  // hostname, and a summary of what connecting does before it starts.
  const flowSteps = [
    { id: 'host', label: t('repository.connectDialog.stepHost') },
    { id: 'code', label: t('repository.connectDialog.stepCode') },
    { id: 'connected', label: t('repository.connectDialog.stepConnected') },
  ];
  const stepId = githubConnectStepId(state);
  const progress = flowProgress(flowSteps, stepId);
  const goBack = () => {
    if (!previousStepId(flowSteps, stepId)) return;
    // Back abandons the one-time code server-side and returns to the
    // host step; the hostname stays in state, so nothing typed is lost.
    setCancelled(true);
    cancel.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BrandIcon icon={siGithub} className="size-5" />
            {t('repository.connectDialog.title')}
          </DialogTitle>
          <DialogDescription>{t('repository.connectDialog.description')}</DialogDescription>
        </DialogHeader>

        <MultiStepProgress
          steps={flowSteps}
          currentId={stepId}
          stepOfLabel={t('multiStepFlow.stepOf', {
            current: progress.current,
            total: progress.total,
          })}
        />

        {state === 'starting' || (state === 'pending' && !data?.code) ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            {t('repository.connectDialog.askingCode')}
          </div>
        ) : state === 'pending' && data?.code ? (
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {t('repository.connectDialog.stepCopy')}
              </span>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-md border bg-muted px-4 py-3 text-center font-mono text-3xl font-semibold tracking-code">
                  {data.code}
                </code>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-12 shrink-0"
                  aria-label={t('repository.connectDialog.copyCode')}
                  onClick={() => void copyCode(data.code as string)}
                >
                  {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
                </Button>
              </div>
            </div>
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {t('repository.connectDialog.stepEnter')}
              </span>
              <Button
                variant="outline"
                onClick={() =>
                  window.open(data.url ?? 'https://github.com/login/device', '_blank', 'noreferrer')
                }
              >
                <ExternalLink className="size-4" />
                {t('repository.connectDialog.openDevice', { hostname: data.hostname })}
              </Button>
            </div>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              {t('repository.connectDialog.waiting')}
              {expiresInMinutes !== null
                ? ` ${t('repository.connectDialog.expiresIn', { minutes: expiresInMinutes })}`
                : ''}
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
                  {t('repository.connectDialog.connectedAsLabel', { login: data?.login })}
                </span>
                <span className="text-xs text-muted-foreground">
                  {(data?.hostname ?? 'github.com') === 'github.com'
                    ? 'github.com'
                    : t('repository.connectDialog.enterpriseHost', {
                        hostname: data?.hostname,
                      })}
                </span>
                {data?.authMethod ? (
                  <span className="text-xs text-muted-foreground">
                    {t(
                      data.authMethod === 'pat'
                        ? 'repository.connectDialog.methodPat'
                        : data.authMethod === 'oauth'
                          ? 'repository.connectDialog.methodOauth'
                          : 'repository.connectDialog.methodDevice',
                    )}
                  </span>
                ) : null}
                {data?.scopes ? (
                  <span className="text-xs text-muted-foreground">
                    {t('repository.connectDialog.scopes', { scopes: data.scopes })}
                  </span>
                ) : null}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('repository.connectDialog.disconnectNote', {
                hostname: data?.hostname ?? 'github.com',
              })}
            </p>
          </div>
        ) : state === 'expired' || state === 'error' ? (
          <div className="grid gap-3 py-2">
            <p className="text-sm text-destructive">
              {data?.error ??
                (state === 'expired'
                  ? t('repository.connectDialog.expired')
                  : t('repository.connectDialog.loginFailed'))}
            </p>
            <HostnameField
              hostname={hostname}
              hostnameError={hostnameError}
              onHostnameChange={(next) => {
                setHostname(next);
                setHostnameError(null);
              }}
              method={method}
              onMethodChange={setMethod}
              oauthConfigured={data?.oauthConfigured ?? false}
              oauthEnabled={data?.oauthEnabled ?? true}
              oauthHostname={data?.oauthHostname ?? null}
              pat={pat}
              patError={patError}
              onPatChange={(next) => {
                setPat(next);
                setPatError(null);
              }}
            />
          </div>
        ) : (
          <div className="grid gap-3 py-2">
            <p className="text-sm text-muted-foreground">
              {data && !data.ghAvailable && method === 'device'
                ? t('repository.connectDialog.ghMissing')
                : t('repository.connectDialog.notConnectedYet')}
            </p>
            <HostnameField
              hostname={hostname}
              hostnameError={hostnameError}
              onHostnameChange={(next) => {
                setHostname(next);
                setHostnameError(null);
              }}
              method={method}
              onMethodChange={setMethod}
              oauthConfigured={data?.oauthConfigured ?? false}
              oauthEnabled={data?.oauthEnabled ?? true}
              oauthHostname={data?.oauthHostname ?? null}
              pat={pat}
              patError={patError}
              onPatChange={(next) => {
                setPat(next);
                setPatError(null);
              }}
            />
          </div>
        )}

        {start.isError ? <p className="text-sm text-destructive">{start.error.message}</p> : null}
        {startOauth.isError ? (
          <p className="text-sm text-destructive">{startOauth.error.message}</p>
        ) : null}

        <DialogFooter>
          {state === 'pending' || state === 'starting' ? (
            <Button variant="outline" disabled={cancel.isPending} onClick={goBack}>
              {t('multiStepFlow.back')}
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
                {t('repository.connectDialog.disconnect')}
              </Button>
              <Button onClick={() => onOpenChange(false)}>
                {t('repository.connectDialog.done')}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                {t('repository.connectDialog.close')}
              </Button>
              <Button
                disabled={
                  start.isPending ||
                  startOauth.isPending ||
                  connectPat.isPending ||
                  (method === 'oauth' &&
                    (!(data?.oauthConfigured ?? false) ||
                      oauthHostMismatch(hostname, data?.oauthHostname ?? null)))
                }
                onClick={() => {
                  let normalized: string;
                  try {
                    normalized = normalizeGithubHostname(hostname);
                  } catch (error) {
                    setHostnameError(
                      error instanceof Error
                        ? error.message
                        : t('repository.connectDialog.invalidHostname'),
                    );
                    document.getElementById('github-hostname')?.focus();
                    return;
                  }
                  setHostname(normalized);
                  setCancelled(false);
                  if (method === 'pat') {
                    try {
                      normalizeGithubPat(pat);
                    } catch (error) {
                      setPatError(
                        error instanceof Error
                          ? error.message
                          : t('repository.connectDialog.patInvalid'),
                      );
                      document.getElementById('github-pat')?.focus();
                      return;
                    }
                    connectPat.mutate({ token: pat.trim(), hostname: normalized });
                    return;
                  }
                  if (method === 'oauth') {
                    startOauth.mutate({ hostname: normalized });
                    return;
                  }
                  start.mutate({ hostname: normalized });
                }}
              >
                <RefreshCw className="size-4" />
                {method === 'pat'
                  ? t('repository.connectDialog.connectWithPat')
                  : method === 'oauth'
                    ? t('repository.connectDialog.connectWithOauth')
                    : state === 'not-connected'
                      ? t('repository.connectDialog.title')
                      : t('repository.connectDialog.tryAgain')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Host step of the connect flow: required hostname with inline
 * error, plus the summarise-before-commit box (host, authorisation
 * method, token storage) shown before the flow starts.
 */
function HostnameField({
  hostname,
  hostnameError,
  onHostnameChange,
  method,
  onMethodChange,
  oauthConfigured,
  oauthEnabled,
  oauthHostname,
  pat,
  patError,
  onPatChange,
}: {
  hostname: string;
  hostnameError: string | null;
  onHostnameChange: (hostname: string) => void;
  method: 'device' | 'pat' | 'oauth';
  onMethodChange: (method: 'device' | 'pat' | 'oauth') => void;
  oauthConfigured: boolean;
  oauthEnabled: boolean;
  oauthHostname: string | null;
  pat: string;
  patError: string | null;
  onPatChange: (pat: string) => void;
}) {
  const { t } = useTranslation();
  const patCreateUrl = patCreateUrlOrNull(hostname);
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="github-hostname">
        {t('repository.connectDialog.hostname')}
        <span aria-hidden="true" className="text-destructive">
          {' *'}
        </span>
      </Label>
      <Input
        id="github-hostname"
        value={hostname}
        onChange={(event) => {
          onHostnameChange(event.target.value);
        }}
        placeholder={t('repository.connectDialog.hostnamePlaceholder')}
        autoComplete="off"
        spellCheck={false}
        aria-required="true"
        aria-invalid={hostnameError ? 'true' : undefined}
        aria-describedby={hostnameError ? 'github-hostname-error' : 'github-hostname-hint'}
      />
      <p id="github-hostname-hint" className="text-xs text-muted-foreground">
        {t('repository.connectDialog.hostnameHint')}
      </p>
      {hostnameError ? (
        <p id="github-hostname-error" role="alert" className="text-sm text-destructive">
          {hostnameError}
        </p>
      ) : null}
      <fieldset className="grid gap-1.5">
        <legend className="text-sm font-medium">{t('repository.connectDialog.method')}</legend>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={method === 'oauth' ? 'default' : 'outline'}
            aria-pressed={method === 'oauth'}
            onClick={() => onMethodChange('oauth')}
          >
            {t('repository.connectDialog.methodOauth')}
          </Button>
          <Button
            size="sm"
            variant={method === 'device' ? 'default' : 'outline'}
            aria-pressed={method === 'device'}
            onClick={() => onMethodChange('device')}
          >
            {t('repository.connectDialog.methodDevice')}
          </Button>
          <Button
            size="sm"
            variant={method === 'pat' ? 'default' : 'outline'}
            aria-pressed={method === 'pat'}
            onClick={() => onMethodChange('pat')}
          >
            {t('repository.connectDialog.methodPat')}
          </Button>
        </div>
      </fieldset>
      {method === 'oauth' ? (
        !oauthEnabled ? (
          <div className="grid gap-1.5 rounded-md border bg-muted px-3 py-2">
            <p className="text-sm font-medium">
              {t('repository.connectDialog.oauthDisabledTitle')}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('repository.connectDialog.oauthDisabled')}
            </p>
          </div>
        ) : oauthConfigured ? (
          <p className="text-xs text-muted-foreground">
            {oauthHostname && oauthHostMismatch(hostname, oauthHostname)
              ? t('repository.connectDialog.oauthHostMismatch', { oauthHostname })
              : t('repository.connectDialog.oauthHint')}
          </p>
        ) : (
          <div className="grid gap-1.5 rounded-md border bg-muted px-3 py-2">
            <p className="text-sm font-medium">
              {t('repository.connectDialog.oauthNotConfiguredTitle')}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('repository.connectDialog.oauthNotConfigured', {
                hostname: hostname.trim() || 'github.com',
              })}{' '}
              <a
                className="underline"
                href={`https://${hostname.trim() || 'github.com'}/settings/applications/new`}
                target="_blank"
                rel="noreferrer"
              >
                {t('repository.connectDialog.oauthRegisterApp')}
              </a>
            </p>
            <code className="font-mono text-xs">
              DOCKFLOW_GITHUB_OAUTH_CLIENT_ID=&lt;client ID&gt;
            </code>
          </div>
        )
      ) : null}
      {method === 'pat' ? (
        <div className="grid gap-1.5">
          <Label htmlFor="github-pat">
            {t('repository.connectDialog.patLabel')}
            <span aria-hidden="true" className="text-destructive">
              {' *'}
            </span>
          </Label>
          <Input
            id="github-pat"
            type="password"
            value={pat}
            onChange={(event) => onPatChange(event.target.value)}
            placeholder="github_pat_…"
            autoComplete="off"
            spellCheck={false}
            aria-required="true"
            aria-invalid={patError ? 'true' : undefined}
            aria-describedby={patError ? 'github-pat-error' : 'github-pat-hint'}
          />
          <p id="github-pat-hint" className="text-xs text-muted-foreground">
            {t('repository.connectDialog.patHint')}{' '}
            {patCreateUrl ? (
              <a className="underline" href={patCreateUrl} target="_blank" rel="noreferrer">
                {t('repository.connectDialog.patCreate')}
              </a>
            ) : null}
          </p>
          {patError ? (
            <p id="github-pat-error" role="alert" className="text-sm text-destructive">
              {patError}
            </p>
          ) : null}
        </div>
      ) : null}
      <MultiStepSummary
        title={t('multiStepFlow.summaryTitle')}
        rows={[
          {
            label: t('repository.connectDialog.summaryHost'),
            value: hostname.trim() || 'github.com',
          },
          {
            label: t('repository.connectDialog.summaryAuthorisation'),
            value:
              method === 'pat'
                ? t('repository.connectDialog.methodPat')
                : method === 'oauth'
                  ? t('repository.connectDialog.methodOauth')
                  : t('repository.connectDialog.summaryAuthorisationValue'),
          },
          {
            label: t('repository.connectDialog.summaryToken'),
            value: t('repository.connectDialog.summaryTokenValue'),
          },
        ]}
      />
    </div>
  );
}
