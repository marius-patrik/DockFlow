import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { Switch } from '@dockflow/lib/components/ui/switch';
import { toast } from '@dockflow/lib/components/ui/toast';
import { encodeOpenSubtitlesCredential } from '@dockflow/plugin-keychain/functions/service-keys/encode-opensubtitles-credential';
import { encodeScrobbleCredential } from '@dockflow/plugin-keychain/functions/service-keys/encode-scrobble-credential';
import { normalizeServiceKeyValue } from '@dockflow/plugin-keychain/functions/service-keys/normalize-service-key-value';
import { resolveAiProviderConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-ai-provider-config';
import { resolveOpenSubtitlesConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-opensubtitles-config';
import { resolveScrobbleConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-scrobble-config';
import {
  isScrobbleService,
  SCROBBLE_SERVICE_INFO,
} from '@dockflow/plugin-keychain/functions/service-keys/scrobble-service';
import { AI_PROVIDER_PRESETS } from '@dockflow/plugin-keychain/functions/service-keys/service-key-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, KeyRound, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getKeychainHost } from './keychain-host/get-keychain-host';
import type { ServiceKeyStatus } from './keychain-host/keychain-host-types';

/**
 * Keychain → Service keys (.agents/notes/requirements/service-keys.md):
 * per-account API keys the server uses on the user's behalf (AI
 * provider, AcoustID, scrobbling, OpenSubtitles). Encrypted per
 * account server-side, never
 * returned — the card shows status + hint, saving replaces.
 */
export function ServiceKeysSection() {
  const { t } = useTranslation();
  const trpc = getKeychainHost().useKeychainApi();
  const list = useQuery(trpc.keychain.serviceKeys.list.queryOptions());
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
      <div className="grid gap-1">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <KeyRound className="size-5" />
          {t('keychain.serviceKeys.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('keychain.serviceKeys.description')}</p>
      </div>
      {list.isPending ? (
        <p className="text-sm text-muted-foreground">{t('keychain.serviceKeys.loading')}</p>
      ) : list.isError ? (
        <p className="text-sm text-destructive">{list.error.message}</p>
      ) : (
        (list.data as ServiceKeyStatus[]).map((status) => (
          <ServiceKeyCard key={status.service} status={status} />
        ))
      )}
    </div>
  );
}

function ServiceKeyCard({ status }: { status: ServiceKeyStatus }) {
  const { t } = useTranslation();
  const trpc = getKeychainHost().useKeychainApi();
  const queryClient = useQueryClient();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState('openai');
  const [baseUrl, setBaseUrl] = useState('');
  const [defaultModel, setDefaultModel] = useState('');
  const [username, setUsername] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [scrobbleBaseUrl, setScrobbleBaseUrl] = useState('');
  const [scrobbleEnabled, setScrobbleEnabled] = useState(true);
  const [authToken, setAuthToken] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const isAi = status.service === 'ai-provider';
  const isOpenSubtitles = status.service === 'opensubtitles';
  const scrobbleService = isScrobbleService(status.service) ? status.service : null;
  const isScrobble = scrobbleService !== null;
  const isAudioscrobbler =
    scrobbleService !== null && SCROBBLE_SERVICE_INFO[scrobbleService].kind === 'audioscrobbler';
  const fieldId = `service-key-${status.service}`;

  useEffect(() => {
    if (isAi) {
      if (typeof status.config.provider === 'string') setProvider(status.config.provider);
      if (typeof status.config.baseUrl === 'string') setBaseUrl(status.config.baseUrl);
      if (typeof status.config.defaultModel === 'string') {
        setDefaultModel(status.config.defaultModel);
      }
    }
    if (isOpenSubtitles && typeof status.config.username === 'string') {
      setUsername(status.config.username);
    }
    if (isScrobble) {
      if (typeof status.config.username === 'string') setUsername(status.config.username);
      if (typeof status.config.apiKey === 'string') setApiKey(status.config.apiKey);
      if (typeof status.config.baseUrl === 'string') setScrobbleBaseUrl(status.config.baseUrl);
      setScrobbleEnabled(status.config.enabled !== false);
    }
  }, [isAi, isOpenSubtitles, isScrobble, status.config]);

  const invalidate = () =>
    void queryClient.invalidateQueries(trpc.keychain.serviceKeys.pathFilter());
  const save = useMutation(
    trpc.keychain.serviceKeys.set.mutationOptions({
      onSuccess: () => {
        setValue('');
        setAccountPassword('');
        setError(null);
        invalidate();
        toast.add({ title: t('keychain.serviceKeys.saved') });
      },
      onError: (mutationError) => setError(mutationError.message),
    }),
  );
  const remove = useMutation(
    trpc.keychain.serviceKeys.remove.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: t('keychain.serviceKeys.removed') });
      },
      onError: (mutationError) => setError(mutationError.message),
    }),
  );

  const authStart = useMutation(
    trpc.keychain.serviceKeys.scrobbleAuthStart.mutationOptions({
      onSuccess: (result) => {
        setConnecting(true);
        setAuthToken(result.token);
        window.open(result.authUrl, '_blank', 'noopener');
        toast.add({ title: t('keychain.serviceKeys.scrobble.connectStarted') });
      },
      onError: (mutationError) => setError(mutationError.message),
    }),
  );
  const authFinish = useMutation(
    trpc.keychain.serviceKeys.scrobbleAuthFinish.mutationOptions({
      onSuccess: () => {
        setConnecting(false);
        setAuthToken('');
        setError(null);
        invalidate();
        toast.add({ title: t('keychain.serviceKeys.scrobble.connected') });
      },
      onError: (mutationError) => setError(mutationError.message),
    }),
  );

  const test = useMutation(
    trpc.keychain.serviceKeys.test.mutationOptions({
      onSuccess: (result) => {
        setTestResult(result.message);
        toast.add({
          title: result.ok
            ? t('keychain.serviceKeys.opensubtitles.testOk')
            : t('keychain.serviceKeys.opensubtitles.testFailed'),
        });
      },
      onError: (mutationError) => setError(mutationError.message),
    }),
  );

  const submit = () => {
    let normalized: string;
    let config: Record<string, unknown> = {};
    try {
      if (isAi) {
        normalized = normalizeServiceKeyValue(value);
        resolveAiProviderConfig({ provider, baseUrl, defaultModel });
        config = { provider, baseUrl, defaultModel };
      } else if (isOpenSubtitles) {
        const resolved = resolveOpenSubtitlesConfig({ username });
        if (accountPassword && !resolved.username) {
          throw new Error(t('keychain.serviceKeys.opensubtitles.usernameRequired'));
        }
        config = { username: resolved.username };
        normalized = encodeOpenSubtitlesCredential({
          apiKey: normalizeServiceKeyValue(value),
          ...(accountPassword ? { password: accountPassword } : {}),
        });
      } else if (isScrobble) {
        const resolved = resolveScrobbleConfig(scrobbleService ?? 'listenbrainz', {
          username,
          apiKey,
          baseUrl: scrobbleBaseUrl,
          enabled: scrobbleEnabled,
        });
        config = {
          username: resolved.username,
          apiKey: resolved.apiKey,
          baseUrl: resolved.baseUrl,
          enabled: resolved.enabled,
        };
        normalized = isAudioscrobbler
          ? encodeScrobbleCredential({ sharedSecret: normalizeServiceKeyValue(value) })
          : encodeScrobbleCredential({ token: normalizeServiceKeyValue(value) });
      } else {
        normalized = normalizeServiceKeyValue(value);
      }
    } catch (validationError) {
      setError(
        validationError instanceof Error ? validationError.message : String(validationError),
      );
      document.getElementById(fieldId)?.focus();
      return;
    }
    save.mutate({ service: status.service, value: normalized, config });
  };

  return (
    <section className="grid gap-3 rounded-lg border border-border p-4">
      <div className="grid gap-0.5">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          {t(`keychain.serviceKeys.${status.service}.title`)}
          {status.configured ? (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Check className="size-3.5 text-[var(--success)]" />
              {(isScrobble || isOpenSubtitles) && status.connected
                ? `${t('keychain.serviceKeys.scrobble.connected')} · ${t('keychain.serviceKeys.configured', { hint: status.hint ?? '' })}`
                : t('keychain.serviceKeys.configured', { hint: status.hint ?? '' })}
            </span>
          ) : null}
        </h3>
        <p className="text-xs text-muted-foreground">
          {t(`keychain.serviceKeys.${status.service}.description`)}
        </p>
      </div>
      {isAi ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={`${fieldId}-provider`}>
              {t('keychain.serviceKeys.aiProvider.provider')}
            </Label>
            <Select value={provider} onValueChange={(next) => next && setProvider(next)}>
              <SelectTrigger id={`${fieldId}-provider`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AI_PROVIDER_PRESETS.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {preset.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${fieldId}-model`}>
              {t('keychain.serviceKeys.aiProvider.defaultModel')}
            </Label>
            <Input
              id={`${fieldId}-model`}
              value={defaultModel}
              onChange={(event) => setDefaultModel(event.target.value)}
              placeholder={t('keychain.serviceKeys.aiProvider.defaultModelPlaceholder')}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          {provider === 'custom' ? (
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor={`${fieldId}-base-url`}>
                {t('keychain.serviceKeys.aiProvider.baseUrl')}
                <span aria-hidden="true" className="text-destructive">
                  {' *'}
                </span>
              </Label>
              <Input
                id={`${fieldId}-base-url`}
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="https://llm.example.com/v1"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          ) : null}
        </div>
      ) : null}
      {isScrobble ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={`${fieldId}-username`}>
              {t('keychain.serviceKeys.scrobble.username')}
            </Label>
            <Input
              id={`${fieldId}-username`}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          {isAudioscrobbler ? (
            <div className="grid gap-1.5">
              <Label htmlFor={`${fieldId}-api-key`}>
                {t('keychain.serviceKeys.scrobble.apiKey')}
                <span aria-hidden="true" className="text-destructive">
                  {' *'}
                </span>
              </Label>
              <Input
                id={`${fieldId}-api-key`}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          ) : null}
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor={`${fieldId}-base-url`}>
              {t('keychain.serviceKeys.scrobble.baseUrl')}
            </Label>
            <Input
              id={`${fieldId}-base-url`}
              value={scrobbleBaseUrl}
              onChange={(event) => setScrobbleBaseUrl(event.target.value)}
              placeholder={t('keychain.serviceKeys.scrobble.baseUrlPlaceholder')}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="flex items-center gap-2 text-sm sm:col-span-2">
            <Switch
              id={`${fieldId}-enabled`}
              checked={scrobbleEnabled}
              onCheckedChange={setScrobbleEnabled}
            />
            <Label htmlFor={`${fieldId}-enabled`}>
              {t('keychain.serviceKeys.scrobble.enabled')}
            </Label>
          </div>
        </div>
      ) : null}
      {isOpenSubtitles ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={`${fieldId}-username`}>
              {t('keychain.serviceKeys.opensubtitles.username')}
            </Label>
            <Input
              id={`${fieldId}-username`}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${fieldId}-password`}>
              {t('keychain.serviceKeys.opensubtitles.password')}
            </Label>
            <Input
              id={`${fieldId}-password`}
              type="password"
              value={accountPassword}
              onChange={(event) => setAccountPassword(event.target.value)}
              placeholder={
                status.configured
                  ? t('keychain.serviceKeys.opensubtitles.passwordKeepPlaceholder')
                  : undefined
              }
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </div>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor={fieldId}>
          {isAudioscrobbler
            ? t('keychain.serviceKeys.scrobble.sharedSecret')
            : isScrobble
              ? t('keychain.serviceKeys.scrobble.token')
              : t('keychain.serviceKeys.keyLabel')}
          <span aria-hidden="true" className="text-destructive">
            {' *'}
          </span>
        </Label>
        <Input
          id={fieldId}
          type="password"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder={
            status.configured
              ? t('keychain.serviceKeys.replacePlaceholder')
              : t('keychain.serviceKeys.placeholder')
          }
          autoComplete="off"
          spellCheck={false}
          aria-required="true"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
        />
        {error ? (
          <p id={`${fieldId}-error`} role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={save.isPending} onClick={submit}>
          {status.configured ? t('keychain.serviceKeys.replace') : t('keychain.serviceKeys.save')}
        </Button>
        {status.configured ? (
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate({ service: status.service })}
          >
            <Trash2 className="size-3.5" />
            {t('keychain.serviceKeys.remove')}
          </Button>
        ) : null}
        {isOpenSubtitles && status.configured ? (
          <Button
            size="sm"
            variant="outline"
            disabled={test.isPending}
            onClick={() => test.mutate({ service: status.service })}
          >
            {t('keychain.serviceKeys.opensubtitles.test')}
          </Button>
        ) : null}
        {isAudioscrobbler && status.configured && !status.connected ? (
          <Button
            size="sm"
            variant="outline"
            disabled={authStart.isPending}
            onClick={() => authStart.mutate({ service: status.service })}
          >
            {t('keychain.serviceKeys.scrobble.connect')}
          </Button>
        ) : null}
      </div>
      {isOpenSubtitles && testResult ? (
        <p className="text-xs text-muted-foreground" role="status">
          {testResult}
        </p>
      ) : null}
      {isAudioscrobbler && connecting ? (
        <div className="grid gap-1.5">
          <p className="text-xs text-muted-foreground">
            {t('keychain.serviceKeys.scrobble.connectHint')}
          </p>
          <Label htmlFor={`${fieldId}-auth-token`}>
            {t('keychain.serviceKeys.scrobble.authToken')}
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id={`${fieldId}-auth-token`}
              value={authToken}
              onChange={(event) => setAuthToken(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              size="sm"
              disabled={authFinish.isPending}
              title={authToken.trim() ? undefined : t('keychain.serviceKeys.scrobble.connectHint')}
              onClick={() =>
                authToken.trim() &&
                authFinish.mutate({ service: status.service, token: authToken.trim() })
              }
            >
              {t('keychain.serviceKeys.scrobble.finishConnect')}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
