import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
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
import { toast } from '@dockflow/lib/components/ui/toast';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from './github-error-toast';
import { SettingsSection } from './settings-section';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { ToggleRow } from './toggle-row';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function PagesSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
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
