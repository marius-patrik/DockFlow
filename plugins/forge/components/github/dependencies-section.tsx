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
import { defaultDependabotConfig } from '@dockflow/lib/default-dependabot-config';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { validateDependabotConfig } from '@dockflow/lib/validate-dependabot-config';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from './github-error-toast';
import { SecuritySectionScroll as SectionScroll } from './security-section-scroll';
import { securitySeverityLabel } from './security-severity-label';
import { SecurityUnavailable as Unavailable } from './security-unavailable';
import { SettingsSection } from './settings-section';
import { splitRepo } from './split-repo';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function DependenciesSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [search, setSearch] = useState('');
  const [base, setBase] = useState('');
  const [head, setHead] = useState('');
  const [reviewRange, setReviewRange] = useState<string | null>(null);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const graph = useQuery(trpc.integrations.githubDependencyGraph.queryOptions({ owner, repo }));
  const config = useQuery(trpc.integrations.githubDependabotConfig.queryOptions({ owner, repo }));
  const review = useQuery({
    ...trpc.integrations.githubDependencyReview.queryOptions({
      owner,
      repo,
      basehead: reviewRange ?? 'main...main',
    }),
    enabled: reviewRange !== null,
  });
  const [configDraft, setConfigDraft] = useState('');
  const [configEditing, setConfigEditing] = useState(false);
  useEffect(() => {
    if (config.data && !configEditing) {
      setConfigDraft(config.data.config?.content ?? defaultDependabotConfig());
    }
  }, [config.data, configEditing]);
  const saveConfig = useMutation(
    trpc.integrations.githubSaveDependabotConfig.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.security.dependabotConfigSaved') });
        setConfigEditing(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotSaveDependabotConfig')),
    }),
  );
  const reviewErrors = reviewSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'dependency-review-base',
            label: t('repository.security.baseRef'),
            value: base,
          },
          {
            fieldId: 'dependency-review-head',
            label: t('repository.security.headRef'),
            value: head,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitReview = () => {
    setReviewSubmitted(true);
    const errors = validateRequiredText(
      [
        { fieldId: 'dependency-review-base', label: t('repository.security.baseRef'), value: base },
        { fieldId: 'dependency-review-head', label: t('repository.security.headRef'), value: head },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    setReviewRange(`${base.trim()}...${head.trim()}`);
  };
  const problems = validateDependabotConfig(configDraft);
  const packages = (graph.data?.graph?.packages ?? []).filter(
    (pkg) =>
      !search.trim() ||
      pkg.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      (pkg.purl ?? '').toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <SectionScroll>
      <SettingsSection
        title={t('repository.security.dependencyGraph')}
        description={t('repository.security.dependencyGraphDescription')}
      >
        {graph.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : graph.isError ? (
          <PanelError
            title={t('repository.security.couldNotLoadDependencyGraph')}
            error={graph.error}
            onRetry={() => void graph.refetch()}
          />
        ) : graph.data.unavailable || !graph.data.graph ? (
          <Unavailable
            title={t('repository.security.dependencyGraphNotAvailable')}
            detail={graph.data.unavailable ?? t('repository.security.enableDependencyGraph')}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                {t('repository.security.packagesCount', { count: graph.data.graph.total })}
              </Badge>
              {graph.data.graph.truncated ? (
                <span className="text-xs text-muted-foreground">
                  {t('repository.security.showingFirst', {
                    count: graph.data.graph.packages.length,
                  })}
                </span>
              ) : null}
              <Input
                aria-label={t('repository.security.filterPackages')}
                placeholder={t('repository.security.filterPackagesPlaceholder')}
                className="ms-auto w-52"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="grid max-h-72 gap-0.5 overflow-auto">
              {packages.map((pkg) => (
                <div
                  key={`${pkg.name}@${pkg.version}`}
                  className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{pkg.name}</span>
                  <span className="text-xs text-muted-foreground">{pkg.version}</span>
                  {pkg.license ? <Badge variant="outline">{pkg.license}</Badge> : null}
                </div>
              ))}
              {packages.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  {t('repository.security.noPackagesMatch')}
                </p>
              ) : null}
            </div>
          </>
        )}
      </SettingsSection>
      <SettingsSection
        title={t('repository.security.dependencyReview')}
        description={t('repository.security.dependencyReviewDescription')}
      >
        <FormErrorSummary errors={reviewErrors} />
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <label htmlFor="dependency-review-base" className="text-xs text-muted-foreground">
              {t('repository.security.baseRef')}
              <RequiredMark />
            </label>
            <Input
              id="dependency-review-base"
              aria-required
              aria-invalid={
                reviewErrors.some((e) => e.fieldId === 'dependency-review-base') || undefined
              }
              aria-describedby={
                reviewErrors.some((e) => e.fieldId === 'dependency-review-base')
                  ? 'dependency-review-base-error'
                  : undefined
              }
              placeholder={t('repository.security.baseRef')}
              className="w-40"
              value={base}
              onChange={(event) => setBase(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitReview()}
            />
            {reviewErrors
              .filter((e) => e.fieldId === 'dependency-review-base')
              .map((e) => (
                <p
                  key={e.fieldId}
                  id="dependency-review-base-error"
                  className="text-xs text-destructive"
                >
                  {e.message}
                </p>
              ))}
          </div>
          <span className="pb-2 text-xs text-muted-foreground">…</span>
          <div className="grid gap-1">
            <label htmlFor="dependency-review-head" className="text-xs text-muted-foreground">
              {t('repository.security.headRef')}
              <RequiredMark />
            </label>
            <Input
              id="dependency-review-head"
              aria-required
              aria-invalid={
                reviewErrors.some((e) => e.fieldId === 'dependency-review-head') || undefined
              }
              aria-describedby={
                reviewErrors.some((e) => e.fieldId === 'dependency-review-head')
                  ? 'dependency-review-head-error'
                  : undefined
              }
              placeholder={t('repository.security.headRef')}
              className="w-40"
              value={head}
              onChange={(event) => setHead(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitReview()}
            />
            {reviewErrors
              .filter((e) => e.fieldId === 'dependency-review-head')
              .map((e) => (
                <p
                  key={e.fieldId}
                  id="dependency-review-head-error"
                  className="text-xs text-destructive"
                >
                  {e.message}
                </p>
              ))}
          </div>
          <Button size="sm" disabled={review.isFetching} onClick={submitReview}>
            {review.isFetching
              ? t('repository.security.reviewing')
              : t('repository.security.review')}
          </Button>
        </div>
        {reviewRange && review.isError ? (
          <PanelError
            title={t('repository.security.dependencyReviewFailed')}
            error={review.error}
            onRetry={() => void review.refetch()}
          />
        ) : reviewRange && review.data?.unavailable ? (
          <p className="text-sm text-muted-foreground">{review.data.unavailable}</p>
        ) : reviewRange && review.data?.review ? (
          <>
            <p className="text-sm">
              {t('repository.security.reviewSummary', {
                added: review.data.review.summary.added,
                removed: review.data.review.summary.removed,
              })}
              {review.data.review.summary.vulnerable
                ? t('repository.security.reviewVulnerable', {
                    count: review.data.review.summary.vulnerable,
                  })
                : ''}
            </p>
            <div className="grid max-h-56 gap-0.5 overflow-auto">
              {review.data.review.changes.map((change) => (
                <div
                  key={`${change.changeType}:${change.ecosystem}:${change.name}@${change.version}`}
                  className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent"
                >
                  <Badge variant={change.changeType === 'added' ? 'secondary' : 'outline'}>
                    {change.changeType === 'added'
                      ? t('repository.security.changeAdded')
                      : change.changeType === 'removed'
                        ? t('repository.security.changeRemoved')
                        : change.changeType}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate">
                    {change.name} <span className="text-muted-foreground">{change.version}</span>
                  </span>
                  {change.vulnerabilities.map((vuln) => (
                    <Badge key={vuln.advisoryGhsaId ?? vuln.advisorySummary} variant="outline">
                      {vuln.severity
                        ? securitySeverityLabel(t, vuln.severity)
                        : t('repository.security.vulnerable')}
                    </Badge>
                  ))}
                </div>
              ))}
              {review.data.review.changes.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  {t('repository.security.noDependencyChanges')}
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </SettingsSection>
      <SettingsSection
        title={t('repository.security.dependabotUpdates')}
        description={t('repository.security.dependabotUpdatesDescription')}
      >
        {config.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : config.isError ? (
          <PanelError
            title={t('repository.security.couldNotLoadDependabotConfig')}
            error={config.error}
            onRetry={() => void config.refetch()}
          />
        ) : configEditing || !config.data.config ? (
          <>
            {!config.data.config ? (
              <p className="text-sm text-muted-foreground">
                {t('repository.security.noDependabotConfig')}
              </p>
            ) : null}
            <Textarea
              aria-label={t('repository.security.dependabotConfigYaml')}
              value={configDraft}
              onChange={(event) => setConfigDraft(event.target.value)}
              rows={10}
              className="font-mono text-xs"
            />
            {problems.map((problem) => (
              <p key={problem} className="text-xs text-destructive">
                {problem}
              </p>
            ))}
            <div className="flex justify-end gap-2">
              {config.data.config ? (
                <Button size="sm" variant="outline" onClick={() => setConfigEditing(false)}>
                  {t('repository.cancel')}
                </Button>
              ) : null}
              <Button
                size="sm"
                disabled={problems.length > 0 || saveConfig.isPending}
                onClick={() =>
                  saveConfig.mutate({
                    owner,
                    repo,
                    content: configDraft,
                    sha: config.data.config?.sha,
                  })
                }
              >
                {saveConfig.isPending
                  ? t('repository.saving')
                  : config.data.config
                    ? t('repository.security.saveConfig')
                    : t('repository.security.createConfig')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <pre className="max-h-56 overflow-auto rounded-md bg-muted/40 px-3 py-2 font-mono text-caption leading-prose">
              {config.data.config.content}
            </pre>
            {config.data.problems.map((problem) => (
              <p key={problem} className="text-xs text-destructive">
                {problem}
              </p>
            ))}
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setConfigEditing(true)}>
                {t('repository.security.editConfig')}
              </Button>
            </div>
          </>
        )}
      </SettingsSection>
    </SectionScroll>
  );
}
