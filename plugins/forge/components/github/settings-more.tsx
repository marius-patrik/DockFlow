import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { formatAbsoluteDateTime } from '@dockflow/lib/date-time/format-absolute-date-time';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getForgeHost } from '../forge-host/get-forge-host';
import {
  githubErrorToast,
  relativeTime,
  SettingsSection,
  selectClassName,
  splitRepo,
  ToggleRow,
  useInvalidateGitHub,
} from './shared';
import { validateDeployKey } from './validate-deploy-key';

/** Deploy keys, Pages, moderation and danger zone (parity slice 7, §16). */

export function DeployKeysSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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

export function PagesSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const pages = useQuery(trpc.integrations.githubPages.queryOptions(base));
  const [branch, setBranch] = useState('main');
  const [path, setPath] = useState<'/' | '/docs'>('/');
  const [cname, setCname] = useState('');
  const upsert = useMutation(
    trpc.integrations.githubUpsertPages.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: t('repository.settingsPage.pagesSaved') });
      },
      onError: githubErrorToast(t('repository.settingsPage.savePagesFailed')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeletePages.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.disablePagesFailed')),
    }),
  );
  const rebuild = useMutation(
    trpc.integrations.githubRequestPagesBuild.mutationOptions({
      onSuccess: () => toast.add({ title: t('repository.settingsPage.pagesBuildRequested') }),
      onError: githubErrorToast(t('repository.settingsPage.pagesBuildFailed')),
    }),
  );
  const site = pages.data?.site;
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted
    ? validateRequiredText(
        [{ fieldId: 'pages-branch', label: t('repository.settingsPage.branch'), value: branch }],
        t('formFieldRequired'),
      )
    : [];
  const submit = () => {
    setSubmitted(true);
    if (!branch.trim()) return focusFormField('pages-branch');
    setSubmitted(false);
    upsert.mutate({
      ...base,
      create: !site,
      buildType: 'legacy',
      sourceBranch: branch.trim(),
      sourcePath: path,
      cname: site ? cname.trim() || null : undefined,
    });
  };

  return (
    <SettingsSection
      title={t('repository.settingsPage.pagesTitle')}
      description={t('repository.settingsPage.pagesDesc')}
    >
      {pages.isPending ? <Skeleton className="h-16" /> : null}
      {pages.isError ? (
        <PanelError title={t('repository.settingsPage.pagesUnavailable')} error={pages.error} />
      ) : null}
      {site ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate">{site.url}</span>
          {site.status ? <Badge variant="outline">{site.status}</Badge> : null}
          {site.sourceBranch ? (
            <Badge variant="outline">
              {site.sourceBranch}
              {site.sourcePath}
            </Badge>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => rebuild.mutate(base)}>
            {t('repository.settingsPage.rebuild')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => remove.mutate(base)}>
            {t('repository.settingsPage.disable')}
          </Button>
        </div>
      ) : pages.data ? (
        <p className="text-xs text-muted-foreground">
          {t('repository.settingsPage.pagesNotEnabled')}
        </p>
      ) : null}
      <FormErrorSummary errors={errors} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1 text-xs text-muted-foreground">
          <label htmlFor="pages-branch">
            {t('repository.settingsPage.branch')}
            <RequiredMark />
          </label>
          <Input
            id="pages-branch"
            aria-label={t('repository.settingsPage.branch')}
            value={branch}
            onChange={(event) => setBranch(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submit()}
            aria-required="true"
            aria-invalid={errors.length > 0 || undefined}
            aria-describedby={errors.length > 0 ? 'pages-branch-error' : undefined}
            className="h-7 w-36"
          />
          {errors[0] ? (
            <p id="pages-branch-error" className="text-destructive">
              {errors[0].message}
            </p>
          ) : null}
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          {t('repository.settingsPage.folder')}
          <ChoiceSelect
            aria-label={t('repository.settingsPage.folder')}
            className={selectClassName}
            value={path}
            onValueChange={(event) => setPath(event as '/' | '/docs')}
          >
            <option value="/">{t('repository.settingsPage.rootFolder')}</option>
            <option value="/docs">/docs</option>
          </ChoiceSelect>
        </div>
        {site ? (
          <div className="grid gap-1 text-xs text-muted-foreground">
            {t('repository.settingsPage.customDomain')}
            <Input
              value={cname}
              onChange={(event) => setCname(event.target.value)}
              placeholder={site.cname ?? 'example.com'}
              className="h-7 w-44"
            />
          </div>
        ) : null}
        <Button size="sm" disabled={upsert.isPending} onClick={submit}>
          {site
            ? t('repository.settingsPage.savePagesSource')
            : t('repository.settingsPage.enablePages')}
        </Button>
      </div>
      {site ? (
        <ToggleRow
          label={t('repository.settingsPage.enforceHttps')}
          checked={site.httpsEnforced ?? false}
          disabled={upsert.isPending}
          onChange={(httpsEnforced) => upsert.mutate({ ...base, httpsEnforced })}
        />
      ) : null}
    </SettingsSection>
  );
}

export function ModerationSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const limits = useQuery(trpc.integrations.githubInteractionLimits.queryOptions(base));
  const setLimits = useMutation(
    trpc.integrations.githubSetInteractionLimits.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.updateLimitsFailed')),
    }),
  );
  return (
    <SettingsSection
      title={t('repository.settingsPage.moderationTitle')}
      description={t('repository.settingsPage.moderationDesc')}
    >
      {limits.isPending ? <Skeleton className="h-10" /> : null}
      {limits.isError ? (
        <PanelError title={t('repository.settingsPage.limitsUnavailable')} error={limits.error} />
      ) : null}
      {limits.data ? (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            {t('repository.settingsPage.whoCanInteract')}
            {limits.data.expiresAt ? (
              <span className="block text-xs text-muted-foreground">
                {t('repository.settingsPage.expiresAt', {
                  date: formatAbsoluteDateTime(
                    limits.data.expiresAt,
                    getAccountLocale().locale,
                    getAccountLocale().timeZone,
                  ),
                })}
              </span>
            ) : null}
          </span>
          <ChoiceSelect
            className={selectClassName}
            value={limits.data.limit ?? 'no_limit'}
            onValueChange={(event) =>
              setLimits.mutate({
                ...base,
                limit: event as
                  | 'existing_users'
                  | 'contributors_only'
                  | 'collaborators_only'
                  | 'no_limit',
                expiry: event === 'no_limit' ? undefined : 'one_week',
              })
            }
          >
            <option value="no_limit">{t('repository.settingsPage.limitEveryone')}</option>
            <option value="existing_users">
              {t('repository.settingsPage.limitExistingUsers')}
            </option>
            <option value="contributors_only">
              {t('repository.settingsPage.limitContributors')}
            </option>
            <option value="collaborators_only">
              {t('repository.settingsPage.limitCollaborators')}
            </option>
          </ChoiceSelect>
        </label>
      ) : null}
    </SettingsSection>
  );
}

export function DangerZone({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const settings = useQuery(trpc.integrations.githubRepoSettings.queryOptions(base));
  const [newOwner, setNewOwner] = useState('');
  const [confirm, setConfirm] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [transferSubmitted, setTransferSubmitted] = useState(false);
  const transferErrors = transferSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'transfer-new-owner',
            label: t('repository.settingsPage.newOwnerPlaceholder'),
            value: newOwner,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const update = useMutation(
    trpc.integrations.githubUpdateRepoSettings.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.updateRepoFailed')),
    }),
  );
  const transfer = useMutation(
    trpc.integrations.githubTransferRepo.mutationOptions({
      onSuccess: (result) => {
        setNewOwner('');
        invalidate();
        toast.add({
          title: t('repository.settingsPage.transferredToast', { name: result.fullName }),
        });
      },
      onError: githubErrorToast(t('repository.settingsPage.transferFailed')),
    }),
  );
  const submitTransfer = () => {
    setTransferSubmitted(true);
    if (!newOwner.trim()) return focusFormField('transfer-new-owner');
    setTransferSubmitted(false);
    transfer.mutate({ ...base, newOwner: newOwner.trim() });
  };
  const remove = useMutation(
    trpc.integrations.githubDeleteRepo.mutationOptions({
      onSuccess: () => {
        setDeleteOpen(false);
        invalidate();
        toast.add({ title: t('repository.settingsPage.deletedToast') });
      },
      onError: githubErrorToast(t('repository.settingsPage.deleteRepoFailed')),
    }),
  );

  return (
    <section className="rounded-md border border-destructive/50">
      <header className="border-b border-destructive/50 bg-destructive/5 px-3 py-2">
        <h3 className="text-sm font-medium text-destructive">
          {t('repository.settingsPage.dangerTitle')}
        </h3>
      </header>
      <div className="grid gap-3 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            {settings.data?.archived
              ? t('repository.settingsPage.unarchiveTitle')
              : t('repository.settingsPage.archiveTitle')}
            <span className="block text-xs text-muted-foreground">
              {t('repository.settingsPage.archivedNote')}
            </span>
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={update.isPending || !settings.data}
            onClick={() => update.mutate({ ...base, archived: !settings.data?.archived })}
          >
            {settings.data?.archived
              ? t('repository.settingsPage.unarchive')
              : t('repository.settingsPage.archive')}
          </Button>
        </div>
        <FormErrorSummary errors={transferErrors} />
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            {t('repository.settingsPage.transferTitle')}
            <span className="block text-xs text-muted-foreground">
              {t('repository.settingsPage.transferDesc')}
            </span>
          </p>
          <div className="grid gap-1 text-xs text-muted-foreground">
            <label htmlFor="transfer-new-owner">
              {t('repository.settingsPage.newOwnerPlaceholder')}
              <RequiredMark />
            </label>
            <Input
              id="transfer-new-owner"
              value={newOwner}
              onChange={(event) => setNewOwner(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitTransfer()}
              aria-required="true"
              aria-invalid={transferErrors.length > 0 || undefined}
              aria-describedby={transferErrors.length > 0 ? 'transfer-new-owner-error' : undefined}
              className="h-7 w-44"
            />
            {transferErrors[0] ? (
              <p id="transfer-new-owner-error" className="text-destructive">
                {transferErrors[0].message}
              </p>
            ) : null}
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={transfer.isPending}
            onClick={submitTransfer}
          >
            {t('repository.settingsPage.transfer')}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            {t('repository.settingsPage.deleteTitle')}
            <span className="block text-xs text-muted-foreground">
              {t('repository.settingsPage.deleteDesc')}
            </span>
          </p>
          <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}>
            {t('repository.settingsPage.deleteRepo')}
          </Button>
        </div>
      </div>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('repository.settingsPage.deleteDialogTitle', { name: fullName })}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t('repository.settingsPage.typeToConfirmBefore')} <code>{base.repo}</code>{' '}
            {t('repository.settingsPage.typeToConfirmAfter')}
          </p>
          <Input
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder={base.repo}
            aria-label={t('repository.settingsPage.confirmAria')}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              {t('repository.settingsPage.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={confirm !== base.repo || remove.isPending}
              onClick={() => remove.mutate({ ...base, confirmName: confirm })}
            >
              {t('repository.settingsPage.deletePermanently')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
