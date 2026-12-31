import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import { SettingsSection } from './settings-section';
import { splitRepo } from './split-repo';
import { ToggleRow } from './toggle-row';
import { useInvalidateGitHub } from './use-invalidate-git-hub';
import { validateDeployKey } from './validate-deploy-key';

export function DeployKeysSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const keys = useQuery(trpc.integrations.githubDeployKeys.queryOptions(base));
  const [title, setTitle] = useState('');
  const [key, setKey] = useState('');
  const [readOnly, setReadOnly] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? validateDeployKey({
        title,
        key,
        titleLabel: t('repository.settingsPage.deployKeyTitlePlaceholder'),
        keyLabel: t('repository.settingsPage.deployKeyLabel'),
        requiredMessage: t('formFieldRequired'),
        keyTooShortMessage: t('repository.settingsPage.deployKeyTooShort'),
      })
    : [];
  const submit = () => {
    setSubmitted(true);
    const [first] = validateDeployKey({
      title,
      key,
      titleLabel: t('repository.settingsPage.deployKeyTitlePlaceholder'),
      keyLabel: t('repository.settingsPage.deployKeyLabel'),
      requiredMessage: t('formFieldRequired'),
      keyTooShortMessage: t('repository.settingsPage.deployKeyTooShort'),
    });
    if (first) return focusFormField(first.fieldId);
    setSubmitted(false);
    create.mutate({ ...base, title: title.trim(), key: key.trim(), readOnly });
  };
  const create = useMutation(
    trpc.integrations.githubCreateDeployKey.mutationOptions({
      onSuccess: () => {
        setTitle('');
        setKey('');
        invalidate();
        toast.add({ title: t('repository.settingsPage.deployKeyAdded') });
      },
      onError: githubErrorToast(t('repository.settingsPage.addDeployKeyFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteDeployKey.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.deleteDeployKeyFailed')),
    }),
  );

  return (
    <SettingsSection
      title={t('repository.settingsPage.deployKeysTitle')}
      description={t('repository.settingsPage.deployKeysDesc')}
    >
      {keys.isPending ? <Skeleton className="h-16" /> : null}
      {keys.isError ? (
        <PanelError title={t('repository.settingsPage.deployKeysUnavailable')} error={keys.error} />
      ) : null}
      {keys.data?.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('repository.settingsPage.noDeployKeys')}</p>
      ) : null}
      {keys.data?.items.map((deployKey) => (
        <div key={deployKey.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{deployKey.title}</span>
          <Badge variant="outline">
            {deployKey.readOnly
              ? t('repository.settingsPage.readOnlyBadge')
              : t('repository.settingsPage.readWriteBadge')}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {t('repository.settingsPage.addedAgo', { time: relativeTime(deployKey.createdAt) })}
            {deployKey.lastUsed
              ? ` · ${t('repository.settingsPage.usedAgo', { time: relativeTime(deployKey.lastUsed) })}`
              : ''}
          </span>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('repository.settingsPage.deleteDeployKeyAria', {
              title: deployKey.title,
            })}
            onClick={() => remove.mutate({ ...base, keyId: deployKey.id })}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <FormErrorSummary errors={errors} />
      <div className="grid gap-2">
        <div className="grid gap-1 text-xs text-muted-foreground">
          <label htmlFor="deploy-key-title">
            {t('repository.settingsPage.deployKeyTitlePlaceholder')}
            <RequiredMark />
          </label>
          <Input
            id="deploy-key-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submit()}
            aria-required="true"
            aria-invalid={errors.some((e) => e.fieldId === 'deploy-key-title') || undefined}
            aria-describedby={
              errors.some((e) => e.fieldId === 'deploy-key-title')
                ? 'deploy-key-title-error'
                : undefined
            }
            className="h-7"
          />
          {errors.find((e) => e.fieldId === 'deploy-key-title') ? (
            <p id="deploy-key-title-error" className="text-destructive">
              {errors.find((e) => e.fieldId === 'deploy-key-title')?.message}
            </p>
          ) : null}
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          <label htmlFor="deploy-key-key">
            {t('repository.settingsPage.deployKeyLabel')}
            <RequiredMark />
          </label>
          <Textarea
            id="deploy-key-key"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="ssh-ed25519 AAAA…"
            rows={2}
            aria-required="true"
            aria-invalid={errors.some((e) => e.fieldId === 'deploy-key-key') || undefined}
            aria-describedby={
              errors.some((e) => e.fieldId === 'deploy-key-key')
                ? 'deploy-key-key-error'
                : undefined
            }
          />
          {errors.find((e) => e.fieldId === 'deploy-key-key') ? (
            <p id="deploy-key-key-error" className="text-destructive">
              {errors.find((e) => e.fieldId === 'deploy-key-key')?.message}
            </p>
          ) : null}
        </div>
        <ToggleRow
          label={t('repository.settingsPage.readOnly')}
          checked={readOnly}
          onChange={setReadOnly}
        />
        <div className="flex justify-end">
          <Button size="sm" disabled={create.isPending} onClick={submit}>
            <Plus className="size-4" /> {t('repository.settingsPage.addDeployKey')}
          </Button>
        </div>
      </div>
    </SettingsSection>
  );
}
