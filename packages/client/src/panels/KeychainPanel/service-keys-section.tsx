import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, KeyRound, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { normalizeServiceKeyValue } from '@/lib/service-keys/normalize-service-key-value';
import { resolveAiProviderConfig } from '@/lib/service-keys/resolve-ai-provider-config';
import { AI_PROVIDER_PRESETS, type ServiceKeyService } from '@/lib/service-keys/service-key-types';
import { useTRPC } from '@/lib/trpc';

interface ServiceKeyStatus {
  service: ServiceKeyService;
  configured: boolean;
  hint: string | null;
  config: Record<string, unknown>;
  updatedAt: string | null;
}

/**
 * Keychain → Service keys (.agents/notes/plans/service-keys.md):
 * per-account API keys the server uses on the user's behalf (AI
 * provider, AcoustID). Encrypted per account server-side, never
 * returned — the card shows status + hint, saving replaces.
 */
export function ServiceKeysSection() {
  const { t } = useTranslation();
  const trpc = useTRPC();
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
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState('openai');
  const [baseUrl, setBaseUrl] = useState('');
  const [defaultModel, setDefaultModel] = useState('');
  const isAi = status.service === 'ai-provider';
  const fieldId = `service-key-${status.service}`;

  useEffect(() => {
    if (!isAi) return;
    if (typeof status.config.provider === 'string') setProvider(status.config.provider);
    if (typeof status.config.baseUrl === 'string') setBaseUrl(status.config.baseUrl);
    if (typeof status.config.defaultModel === 'string') {
      setDefaultModel(status.config.defaultModel);
    }
  }, [isAi, status.config]);

  const invalidate = () =>
    void queryClient.invalidateQueries(trpc.keychain.serviceKeys.pathFilter());
  const save = useMutation(
    trpc.keychain.serviceKeys.set.mutationOptions({
      onSuccess: () => {
        setValue('');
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

  const submit = () => {
    let normalized: string;
    try {
      normalized = normalizeServiceKeyValue(value);
      if (isAi) resolveAiProviderConfig({ provider, baseUrl, defaultModel });
    } catch (validationError) {
      setError(
        validationError instanceof Error ? validationError.message : String(validationError),
      );
      document.getElementById(fieldId)?.focus();
      return;
    }
    save.mutate({
      service: status.service,
      value: normalized,
      config: isAi ? { provider, baseUrl, defaultModel } : {},
    });
  };

  return (
    <section className="grid gap-3 rounded-lg border border-border p-4">
      <div className="grid gap-0.5">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          {t(`keychain.serviceKeys.${status.service}.title`)}
          {status.configured ? (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Check className="size-3.5 text-[var(--success)]" />
              {t('keychain.serviceKeys.configured', { hint: status.hint ?? '' })}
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
      <div className="grid gap-1.5">
        <Label htmlFor={fieldId}>
          {t('keychain.serviceKeys.keyLabel')}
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
      </div>
    </section>
  );
}
